import { createHash } from "node:crypto";
import type {
  NormalizedAccount,
  NormalizedTransaction,
} from "@/lib/openbanking/types";

export interface PlaidLikeAccount {
  account_id?: string;
  accountId?: string;
  name?: string | null;
  official_name?: string | null;
  officialName?: string | null;
  mask?: string | null;
  type?: string | null;
  subtype?: string | null;
  balances?: {
    current?: number | null;
    available?: number | null;
    iso_currency_code?: string | null;
    unofficial_currency_code?: string | null;
  } | null;
  iso_currency_code?: string | null;
  current_balance?: number | null;
  available_balance?: number | null;
}

export interface PlaidLikeTransaction {
  transaction_id?: string;
  transactionId?: string;
  account_id?: string;
  accountId?: string;
  date?: string;
  authorized_date?: string | null;
  authorizedDate?: string | null;
  name?: string | null;
  merchant_name?: string | null;
  merchantName?: string | null;
  amount?: number | null;
  iso_currency_code?: string | null;
  unofficial_currency_code?: string | null;
  currency?: string | null;
  pending?: boolean | null;
  category?: string[] | string | null;
  personal_finance_category?: {
    primary?: string | null;
    detailed?: string | null;
  } | null;
  payment_channel?: string | null;
  paymentChannel?: string | null;
}

export interface InternalTransferCandidate {
  id?: string;
  accountId: string;
  date: string;
  amount: number;
  isInternalTransfer?: boolean;
}

const DEFAULT_TRANSFER_TOLERANCE = 0.01;

export function normalizeMerchantName(raw: string | null | undefined): string {
  if (!raw) return "";

  let value = raw.trim();
  value = value.replace(/\s+/g, " ");
  value = value.replace(/\b(?:pos|visa|mastercard|debit|credit|card)\b/gi, " ");
  value = value.replace(/\b\d{2}[\/\-]\d{2}(?:[\/\-]\d{2,4})?\b/g, " ");
  value = value.replace(/\b(?:ref|txn|id)[:#]?\s*[a-z0-9-]+\b/gi, " ");
  value = value.replace(/[*#_]+/g, " ");
  value = value.replace(/\s+/g, " ").trim();

  return value;
}

export function merchantKey(raw: string | null | undefined): string {
  return normalizeMerchantName(raw)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 48);
}

function currencyFrom(
  primary?: string | null,
  unofficial?: string | null,
  fallback = "GBP"
): string {
  return (primary || unofficial || fallback).toUpperCase();
}

function categoryFrom(tx: PlaidLikeTransaction): string | undefined {
  if (tx.personal_finance_category?.primary) {
    return tx.personal_finance_category.primary;
  }
  if (Array.isArray(tx.category) && tx.category.length > 0) {
    return tx.category[0];
  }
  if (typeof tx.category === "string" && tx.category) {
    return tx.category;
  }
  return undefined;
}

function detailedCategoryFrom(tx: PlaidLikeTransaction): string | undefined {
  const detailed = tx.personal_finance_category?.detailed;
  if (typeof detailed === "string" && detailed.trim()) {
    return detailed.trim();
  }
  return undefined;
}

export function normalizeAccount(
  raw: PlaidLikeAccount,
  institution?: { id?: string; name?: string }
): NormalizedAccount {
  const providerAccountId = raw.account_id ?? raw.accountId;
  if (!providerAccountId) {
    throw new Error("Account is missing provider account id");
  }

  const current =
    raw.balances?.current ?? raw.current_balance ?? 0;
  const available = raw.balances?.available ?? raw.available_balance ?? undefined;

  return {
    providerAccountId,
    name: raw.name?.trim() || raw.official_name?.trim() || raw.officialName?.trim() || "Account",
    officialName: raw.official_name ?? raw.officialName ?? undefined,
    mask: raw.mask ?? undefined,
    type: raw.type ?? "other",
    subtype: raw.subtype ?? undefined,
    currency: currencyFrom(
      raw.balances?.iso_currency_code ?? raw.iso_currency_code,
      raw.balances?.unofficial_currency_code
    ),
    currentBalance: Number(current) || 0,
    availableBalance:
      available === null || available === undefined ? undefined : Number(available),
    institutionId: institution?.id,
    institutionName: institution?.name,
  };
}

export function normalizeTransaction(
  raw: PlaidLikeTransaction
): NormalizedTransaction {
  const providerTransactionId = raw.transaction_id ?? raw.transactionId;
  const accountProviderId = raw.account_id ?? raw.accountId;
  if (!providerTransactionId || !accountProviderId) {
    throw new Error("Transaction is missing provider ids");
  }
  if (!raw.date) {
    throw new Error("Transaction is missing date");
  }

  const name =
    raw.name?.trim() ||
    raw.merchant_name?.trim() ||
    raw.merchantName?.trim() ||
    "Transaction";
  const merchant = raw.merchant_name ?? raw.merchantName ?? undefined;
  const normalizedMerchant = merchant ? normalizeMerchantName(merchant) : "";

  return {
    providerTransactionId,
    accountProviderId,
    date: raw.date.slice(0, 10),
    authorizedDate: (raw.authorized_date ?? raw.authorizedDate ?? undefined)?.slice(0, 10),
    name,
    merchantName: normalizedMerchant || undefined,
    amount: Number(raw.amount ?? 0),
    currency: currencyFrom(
      raw.iso_currency_code ?? raw.currency,
      raw.unofficial_currency_code
    ),
    pending: Boolean(raw.pending),
    category: categoryFrom(raw),
    detailedCategory: detailedCategoryFrom(raw),
    paymentChannel: raw.payment_channel ?? raw.paymentChannel ?? undefined,
  };
}

export function buildDedupeHash(
  accountId: string,
  date: string,
  amount: number,
  description: string
): string {
  const normalizedDate = date.slice(0, 10);
  const normalizedAmount = Number(amount).toFixed(2);
  const normalizedDescription = normalizeMerchantName(description).toLowerCase();
  const payload = `${accountId}|${normalizedDate}|${normalizedAmount}|${normalizedDescription}`;
  return createHash("sha256").update(payload).digest("hex");
}

function amountsAreOpposite(
  a: number,
  b: number,
  tolerance: number
): boolean {
  if (a === 0 || b === 0) return false;
  if (Math.sign(a) === Math.sign(b)) return false;
  return Math.abs(Math.abs(a) - Math.abs(b)) <= tolerance;
}

/**
 * Flag pairs of opposite-signed amounts on the same day across different accounts.
 * Tolerance is absolute (default 1 penny). Mutates a shallow copy and returns it.
 */
export function flagInternalTransfers<T extends InternalTransferCandidate>(
  txs: T[],
  tolerance = DEFAULT_TRANSFER_TOLERANCE
): Array<T & { isInternalTransfer: boolean }> {
  const flagged = txs.map((tx) => ({
    ...tx,
    isInternalTransfer: Boolean(tx.isInternalTransfer),
  }));
  const used = new Set<number>();

  for (let i = 0; i < flagged.length; i++) {
    if (used.has(i)) continue;
    const left = flagged[i];

    for (let j = i + 1; j < flagged.length; j++) {
      if (used.has(j)) continue;
      const right = flagged[j];

      if (left.accountId === right.accountId) continue;
      if (left.date.slice(0, 10) !== right.date.slice(0, 10)) continue;
      if (!amountsAreOpposite(left.amount, right.amount, tolerance)) continue;

      flagged[i] = { ...left, isInternalTransfer: true };
      flagged[j] = { ...right, isInternalTransfer: true };
      used.add(i);
      used.add(j);
      break;
    }
  }

  return flagged;
}
