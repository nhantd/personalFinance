import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupportedCurrency } from "@/lib/currencies";
import {
  mapOpenBankingCategory,
  resolveTransactionDescription,
  shouldFlagAsInternalTransfer,
} from "@/lib/openbanking/categories";
import { decryptAccessToken } from "@/lib/openbanking/crypto";
import { getOpenBankingProvider } from "@/lib/openbanking/index";
import {
  buildDedupeHash,
  flagInternalTransfers,
} from "@/lib/openbanking/normalize";
import {
  getPlaidErrorPayload,
  getPlaidItemMetadata,
} from "@/lib/openbanking/plaid";
import type { NormalizedTransaction } from "@/lib/openbanking/types";
import type { BankConnection, BankConnectionStatus } from "@/lib/types/database";

const LOGIN_REQUIRED_CODES = new Set([
  "ITEM_LOGIN_REQUIRED",
  "ITEM_LOCKED",
  "USER_SETUP_REQUIRED",
  "INVALID_CREDENTIALS",
  "INVALID_MFA",
  "INVALID_UPDATED_USERNAME",
]);

const REVOKED_CODES = new Set([
  "ITEM_NOT_FOUND",
  "INVALID_ACCESS_TOKEN",
  "USER_PERMISSION_REVOKED",
]);

export interface SyncConnectionResult {
  connectionId: string;
  status: BankConnectionStatus;
  accountsUpserted: number;
  added: number;
  modified: number;
  removed: number;
  error?: string;
}

type ConnectionRow = BankConnection;

interface AccountLookup {
  id: string;
  provider_account_id: string | null;
  currency: string;
}

function toStoredCurrency(code: string, fallback = "GBP"): string {
  const upper = code.trim().toUpperCase();
  return isSupportedCurrency(upper) ? upper : fallback;
}

function persistAmount(plaidSignedAmount: number): {
  amount: number;
  is_income: boolean;
} {
  return {
    amount: Math.abs(plaidSignedAmount),
    is_income: plaidSignedAmount < 0,
  };
}

async function loadSecret(
  admin: SupabaseClient,
  connectionId: string
): Promise<string> {
  const { data, error } = await admin
    .from("bank_connection_secrets")
    .select("encrypted_access_token")
    .eq("connection_id", connectionId)
    .maybeSingle();

  if (error || !data?.encrypted_access_token) {
    throw new Error(error?.message ?? "Connection secret not found");
  }

  return decryptAccessToken(data.encrypted_access_token);
}

async function markConnectionError(
  admin: SupabaseClient,
  connectionId: string,
  error: unknown
): Promise<BankConnectionStatus> {
  const { errorCode, errorMessage } = getPlaidErrorPayload(error);
  let status: BankConnectionStatus = "error";

  if (errorCode && REVOKED_CODES.has(errorCode)) {
    status = "revoked";
  } else if (errorCode === "PENDING_EXPIRATION") {
    status = "expired";
  } else if (errorCode && LOGIN_REQUIRED_CODES.has(errorCode)) {
    status = "error";
  }

  await admin
    .from("bank_connections")
    .update({
      status,
      error: errorCode ? `${errorCode}: ${errorMessage}` : errorMessage,
      updated_at: new Date().toISOString(),
    })
    .eq("id", connectionId);

  return status;
}

async function upsertAccounts(
  admin: SupabaseClient,
  connection: ConnectionRow,
  accounts: Awaited<
    ReturnType<ReturnType<typeof getOpenBankingProvider>["syncAccounts"]>
  >["accounts"]
): Promise<Map<string, AccountLookup>> {
  const lookup = new Map<string, AccountLookup>();
  const today = new Date().toISOString().slice(0, 10);

  for (const account of accounts) {
    const currency = toStoredCurrency(account.currency);
    const payload = {
      user_id: connection.user_id,
      connection_id: connection.id,
      provider_account_id: account.providerAccountId,
      name: account.name,
      institution:
        account.institutionName ?? connection.institution_name ?? null,
      currency,
      current_balance: account.currentBalance,
      available_balance: account.availableBalance ?? null,
      balance_as_of: today,
      account_type: account.subtype ?? account.type,
      mask: account.mask ?? null,
    };

    const { data: existing } = await admin
      .from("accounts")
      .select("id, provider_account_id, currency")
      .eq("connection_id", connection.id)
      .eq("provider_account_id", account.providerAccountId)
      .maybeSingle();

    if (existing) {
      const { error } = await admin
        .from("accounts")
        .update({
          name: payload.name,
          institution: payload.institution,
          currency: payload.currency,
          current_balance: payload.current_balance,
          available_balance: payload.available_balance,
          balance_as_of: payload.balance_as_of,
          account_type: payload.account_type,
          mask: payload.mask,
        })
        .eq("id", existing.id);

      if (error) throw new Error(error.message);
      lookup.set(account.providerAccountId, {
        id: existing.id,
        provider_account_id: existing.provider_account_id,
        currency: payload.currency,
      });
      continue;
    }

    const { data: created, error } = await admin
      .from("accounts")
      .insert(payload)
      .select("id, provider_account_id, currency")
      .single();

    if (error || !created) {
      throw new Error(error?.message ?? "Could not create connected account");
    }

    lookup.set(account.providerAccountId, created);
  }

  return lookup;
}

async function findExistingTransaction(
  admin: SupabaseClient,
  userId: string,
  accountId: string,
  providerTransactionId: string,
  dedupeHash: string
) {
  const { data: byProvider } = await admin
    .from("transactions")
    .select("id")
    .eq("account_id", accountId)
    .eq("provider_transaction_id", providerTransactionId)
    .maybeSingle();

  if (byProvider) return byProvider.id as string;

  const { data: byHash } = await admin
    .from("transactions")
    .select("id")
    .eq("user_id", userId)
    .eq("dedupe_hash", dedupeHash)
    .maybeSingle();

  return (byHash?.id as string | undefined) ?? null;
}

async function upsertNormalizedTransactions(
  admin: SupabaseClient,
  connection: ConnectionRow,
  accountLookup: Map<string, AccountLookup>,
  transactions: NormalizedTransaction[]
): Promise<number> {
  let written = 0;

  for (const tx of transactions) {
    const account = accountLookup.get(tx.accountProviderId);
    if (!account) continue;

    const { amount, is_income } = persistAmount(tx.amount);
    const description = resolveTransactionDescription(tx.merchantName, tx.name);
    const dedupeHash = buildDedupeHash(
      account.id,
      tx.date,
      amount,
      description
    );
    const category = mapOpenBankingCategory(
      tx.category,
      is_income,
      tx.detailedCategory
    );
    const is_internal_transfer = shouldFlagAsInternalTransfer({
      category,
      description,
      detailedCategory: tx.detailedCategory,
    });

    const row = {
      user_id: connection.user_id,
      account_id: account.id,
      statement_id: null,
      date: tx.date,
      description,
      amount,
      currency: toStoredCurrency(tx.currency, account.currency),
      category,
      is_income,
      source: "open_banking" as const,
      provider_transaction_id: tx.providerTransactionId,
      merchant_name: tx.merchantName ?? null,
      pending: tx.pending,
      is_internal_transfer,
      dedupe_hash: dedupeHash,
    };

    const existingId = await findExistingTransaction(
      admin,
      connection.user_id,
      account.id,
      tx.providerTransactionId,
      dedupeHash
    );

    if (existingId) {
      const { error } = await admin
        .from("transactions")
        .update({
          date: row.date,
          description: row.description,
          amount: row.amount,
          currency: row.currency,
          category: row.category,
          is_income: row.is_income,
          source: row.source,
          provider_transaction_id: row.provider_transaction_id,
          merchant_name: row.merchant_name,
          pending: row.pending,
          is_internal_transfer: row.is_internal_transfer,
          dedupe_hash: row.dedupe_hash,
          statement_id: null,
        })
        .eq("id", existingId);

      if (error) throw new Error(error.message);
    } else {
      const { error } = await admin.from("transactions").insert(row);
      if (error) throw new Error(error.message);
    }

    written += 1;
  }

  return written;
}

async function removeTransactions(
  admin: SupabaseClient,
  userId: string,
  providerTransactionIds: string[]
): Promise<number> {
  if (providerTransactionIds.length === 0) return 0;

  const { data, error } = await admin
    .from("transactions")
    .delete()
    .eq("user_id", userId)
    .eq("source", "open_banking")
    .in("provider_transaction_id", providerTransactionIds)
    .select("id");

  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

async function refreshInternalTransferFlags(
  admin: SupabaseClient,
  userId: string
) {
  const since = new Date();
  since.setDate(since.getDate() - 400);
  const sinceDate = since.toISOString().slice(0, 10);

  const { data, error } = await admin
    .from("transactions")
    .select("id, account_id, date, amount, is_income, is_internal_transfer")
    .eq("user_id", userId)
    .eq("source", "open_banking")
    .gte("date", sinceDate);

  if (error || !data?.length) return;

  const candidates = data.map((tx) => ({
    id: tx.id as string,
    accountId: tx.account_id as string,
    date: tx.date as string,
    amount: tx.is_income ? -Number(tx.amount) : Number(tx.amount),
    isInternalTransfer: Boolean(tx.is_internal_transfer),
  }));

  const flagged = flagInternalTransfers(candidates);
  const toFlag = flagged.filter(
    (tx, index) => tx.isInternalTransfer && !candidates[index].isInternalTransfer
  );

  if (toFlag.length === 0) return;

  await admin
    .from("transactions")
    .update({ is_internal_transfer: true, category: "transfer" })
    .in(
      "id",
      toFlag.map((tx) => tx.id)
    );
}

async function pullAllTransactions(
  accessToken: string,
  startCursor: string | null
) {
  const provider = getOpenBankingProvider();
  const added: NormalizedTransaction[] = [];
  const modified: NormalizedTransaction[] = [];
  const removed: string[] = [];

  let cursor = startCursor;
  let hasMore = true;
  let pages = 0;
  const maxPages = 40;

  while (hasMore && pages < maxPages) {
    try {
      const page = await provider.syncTransactions(accessToken, cursor);
      added.push(...page.added);
      modified.push(...page.modified);
      removed.push(...page.removed.map((tx) => tx.providerTransactionId));
      cursor = page.nextCursor;
      hasMore = page.hasMore;
      pages += 1;
    } catch (error) {
      const { errorCode } = getPlaidErrorPayload(error);
      if (errorCode === "TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION") {
        added.length = 0;
        modified.length = 0;
        removed.length = 0;
        cursor = startCursor;
        hasMore = true;
        pages = 0;
        continue;
      }
      throw error;
    }
  }

  return { added, modified, removed, nextCursor: cursor };
}

export async function syncBankConnection(
  connectionId: string,
  options?: { userId?: string }
): Promise<SyncConnectionResult> {
  const admin = createAdminClient();

  let query = admin.from("bank_connections").select("*").eq("id", connectionId);
  if (options?.userId) {
    query = query.eq("user_id", options.userId);
  }

  const { data: connection, error } = await query.maybeSingle();
  if (error || !connection) {
    throw new Error(error?.message ?? "Connection not found");
  }

  const row = connection as ConnectionRow;

  if (row.status === "revoked") {
    return {
      connectionId,
      status: "revoked",
      accountsUpserted: 0,
      added: 0,
      modified: 0,
      removed: 0,
      error: "Connection has been revoked",
    };
  }

  try {
    const accessToken = await loadSecret(admin, row.id);
    const provider = getOpenBankingProvider();
    const { accounts } = await provider.syncAccounts(accessToken);
    const accountLookup = await upsertAccounts(admin, row, accounts);

    const pulled = await pullAllTransactions(accessToken, row.sync_cursor);
    const added = await upsertNormalizedTransactions(
      admin,
      row,
      accountLookup,
      pulled.added
    );
    const modified = await upsertNormalizedTransactions(
      admin,
      row,
      accountLookup,
      pulled.modified
    );
    const removed = await removeTransactions(
      admin,
      row.user_id,
      pulled.removed
    );

    await refreshInternalTransferFlags(admin, row.user_id);
    try {
      const { refreshRecurringSeries } = await import(
        "@/lib/openbanking/recurring-store"
      );
      await refreshRecurringSeries(admin, row.user_id);
    } catch (recurringError) {
      console.error("Recurring series refresh failed:", recurringError);
    }

    let consentExpiresAt = row.consent_expires_at;
    try {
      const metadata = await getPlaidItemMetadata(accessToken);
      consentExpiresAt = metadata.consentExpiresAt;
      if (metadata.institutionName || metadata.institutionId) {
        await admin
          .from("bank_connections")
          .update({
            institution_id: metadata.institutionId,
            institution_name: metadata.institutionName,
          })
          .eq("id", row.id);
      }
    } catch {
      // Consent metadata is best-effort; transaction sync already succeeded.
    }

    const expired =
      consentExpiresAt !== null &&
      new Date(consentExpiresAt).getTime() <= Date.now();

    await admin
      .from("bank_connections")
      .update({
        status: expired ? "expired" : "active",
        last_synced_at: new Date().toISOString(),
        sync_cursor: pulled.nextCursor,
        consent_expires_at: consentExpiresAt,
        error: expired ? "Consent expired" : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", row.id);

    return {
      connectionId: row.id,
      status: expired ? "expired" : "active",
      accountsUpserted: accounts.length,
      added,
      modified,
      removed,
    };
  } catch (syncError) {
    const status = await markConnectionError(admin, row.id, syncError);
    const { errorMessage } = getPlaidErrorPayload(syncError);
    return {
      connectionId: row.id,
      status,
      accountsUpserted: 0,
      added: 0,
      modified: 0,
      removed: 0,
      error: errorMessage,
    };
  }
}

export async function syncUserConnections(
  userId: string,
  connectionId?: string
): Promise<SyncConnectionResult[]> {
  const admin = createAdminClient();
  let query = admin
    .from("bank_connections")
    .select("id")
    .eq("user_id", userId)
    .in("status", ["active", "error", "expired", "pending"]);

  if (connectionId) {
    query = query.eq("id", connectionId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  const results: SyncConnectionResult[] = [];
  for (const connection of data ?? []) {
    results.push(await syncBankConnection(connection.id, { userId }));
  }
  return results;
}

export async function syncActiveConnections(limit = 50): Promise<{
  attempted: number;
  results: SyncConnectionResult[];
}> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("bank_connections")
    .select("id")
    .eq("status", "active")
    .order("last_synced_at", { ascending: true, nullsFirst: true })
    .limit(limit);

  if (error) throw new Error(error.message);

  const results: SyncConnectionResult[] = [];
  for (const connection of data ?? []) {
    results.push(await syncBankConnection(connection.id));
  }

  return { attempted: results.length, results };
}

export async function loadConnectionAccessToken(
  connectionId: string,
  userId: string
): Promise<{ connection: ConnectionRow; accessToken: string }> {
  const admin = createAdminClient();
  const { data: connection, error } = await admin
    .from("bank_connections")
    .select("*")
    .eq("id", connectionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !connection) {
    throw new Error("Connection not found");
  }

  const accessToken = await loadSecret(admin, connectionId);
  return { connection: connection as ConnectionRow, accessToken };
}
