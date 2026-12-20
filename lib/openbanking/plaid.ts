import {
  Configuration,
  CountryCode,
  PlaidApi,
  PlaidEnvironments,
  Products,
  type AccountBase,
  type Transaction,
} from "plaid/legacy";
import { BRAND } from "@/lib/brand";
import { getPlaidConfig, type PlaidEnvName } from "@/lib/openbanking/config";
import { normalizeAccount, normalizeTransaction } from "@/lib/openbanking/normalize";
import type {
  CreateLinkTokenInput,
  OpenBankingProviderAdapter,
} from "@/lib/openbanking/provider";
import type {
  ExchangeResult,
  LinkTokenResult,
  NormalizedAccount,
  SyncAccountsResult,
  SyncTransactionsResult,
} from "@/lib/openbanking/types";

const DEFAULT_COUNTRY_CODES = [CountryCode.Gb];
const DEFAULT_PRODUCTS = [Products.Transactions];

export interface PlaidItemMetadata {
  itemId: string;
  institutionId: string | null;
  institutionName: string | null;
  consentExpiresAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
}

export class OpenBankingConfigError extends Error {
  constructor(message = "Open Banking is not configured") {
    super(message);
    this.name = "OpenBankingConfigError";
  }
}

function plaidBasePath(env: PlaidEnvName): string {
  if (env === "production") return PlaidEnvironments.production;
  return PlaidEnvironments.sandbox;
}

function resolveCountryCodes(codes?: string[]): CountryCode[] {
  if (!codes?.length) return DEFAULT_COUNTRY_CODES;
  const allowed = new Set<string>(Object.values(CountryCode));
  const resolved = codes
    .map((code) => code.trim().toUpperCase())
    .filter((code): code is CountryCode => allowed.has(code));
  return resolved.length > 0 ? resolved : DEFAULT_COUNTRY_CODES;
}

function resolveProducts(products: string[]): Products[] {
  const allowed = new Set<string>(Object.values(Products));
  const resolved = products
    .map((product) => product.trim().toLowerCase())
    .filter((product): product is Products => allowed.has(product));
  return resolved.length > 0 ? resolved : DEFAULT_PRODUCTS;
}

function defaultRedirectUri(): string | undefined {
  const fromEnv = process.env.PLAID_REDIRECT_URI?.trim();
  if (fromEnv) return fromEnv;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl) return undefined;
  return `${appUrl.replace(/\/$/, "")}/accounts`;
}

function defaultWebhookUrl(): string | undefined {
  const fromEnv = process.env.PLAID_WEBHOOK_URL?.trim();
  if (fromEnv) return fromEnv;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!appUrl) return undefined;
  return `${appUrl.replace(/\/$/, "")}/api/openbanking/webhook`;
}

function asPlaidAccount(account: AccountBase) {
  return {
    account_id: account.account_id,
    name: account.name,
    official_name: account.official_name,
    mask: account.mask,
    type: account.type,
    subtype: account.subtype,
    balances: account.balances,
  };
}

function asPlaidTransaction(tx: Transaction) {
  return {
    transaction_id: tx.transaction_id,
    account_id: tx.account_id,
    date: tx.date,
    authorized_date: tx.authorized_date,
    name: tx.name,
    merchant_name: tx.merchant_name,
    amount: tx.amount,
    iso_currency_code: tx.iso_currency_code,
    unofficial_currency_code: tx.unofficial_currency_code,
    pending: tx.pending,
    category: tx.category,
    personal_finance_category: tx.personal_finance_category,
    payment_channel: tx.payment_channel ? String(tx.payment_channel) : null,
  };
}

export function getPlaidErrorPayload(error: unknown): {
  errorCode: string | null;
  errorMessage: string;
} {
  if (typeof error === "object" && error !== null) {
    const response = (error as { response?: { data?: Record<string, unknown> } })
      .response;
    const data = response?.data;
    if (data) {
      const errorCode =
        typeof data.error_code === "string" ? data.error_code : null;
      const errorMessage =
        (typeof data.display_message === "string" && data.display_message) ||
        (typeof data.error_message === "string" && data.error_message) ||
        errorCode ||
        "Plaid request failed";
      return { errorCode, errorMessage };
    }

    if (error instanceof Error) {
      return { errorCode: null, errorMessage: error.message };
    }
  }

  return { errorCode: null, errorMessage: "Plaid request failed" };
}

export function createPlaidClient(): PlaidApi {
  const config = getPlaidConfig();
  if (!config) {
    throw new OpenBankingConfigError();
  }

  const configuration = new Configuration({
    basePath: plaidBasePath(config.env),
    baseOptions: {
      headers: {
        "PLAID-CLIENT-ID": config.clientId,
        "PLAID-SECRET": config.secret,
      },
    },
  });

  return new PlaidApi(configuration);
}

async function fetchInstitution(
  client: PlaidApi,
  institutionId: string | null | undefined,
  countryCodes: CountryCode[]
): Promise<{ id?: string; name?: string } | undefined> {
  if (!institutionId) return undefined;

  try {
    const response = await client.institutionsGetById({
      institution_id: institutionId,
      country_codes: countryCodes,
    });
    return {
      id: response.data.institution.institution_id,
      name: response.data.institution.name,
    };
  } catch {
    return { id: institutionId };
  }
}

async function fetchItemMetadata(
  client: PlaidApi,
  accessToken: string,
  countryCodes: CountryCode[]
): Promise<PlaidItemMetadata> {
  const response = await client.itemGet({ access_token: accessToken });
  const item = response.data.item;
  const institution = await fetchInstitution(
    client,
    item.institution_id,
    countryCodes
  );

  return {
    itemId: item.item_id,
    institutionId: institution?.id ?? item.institution_id ?? null,
    institutionName: institution?.name ?? item.institution_name ?? null,
    consentExpiresAt: item.consent_expiration_time,
    errorCode: item.error?.error_code ?? null,
    errorMessage: item.error?.error_message ?? null,
  };
}

export async function getPlaidItemMetadata(
  accessToken: string
): Promise<PlaidItemMetadata> {
  return fetchItemMetadata(createPlaidClient(), accessToken, DEFAULT_COUNTRY_CODES);
}

export async function getPlaidWebhookVerificationKey(keyId: string) {
  const client = createPlaidClient();
  const response = await client.webhookVerificationKeyGet({ key_id: keyId });
  return response.data.key;
}

export function createPlaidAdapter(): OpenBankingProviderAdapter & {
  getAccounts(accessToken: string): Promise<NormalizedAccount[]>;
  removeItem(accessToken: string): Promise<void>;
} {
  const client = createPlaidClient();
  const config = getPlaidConfig();
  if (!config) {
    throw new OpenBankingConfigError();
  }

  const products = resolveProducts(config.products);
  // Keep required products minimal (transactions) so cash banks still connect.
  // Investments is optional so UK investment/pension institutions (e.g. Vanguard)
  // can also grant investment access without blocking non-investment banks.
  const optionalProducts = products.includes(Products.Investments)
    ? undefined
    : [Products.Investments];

  async function createLinkToken(
    input: CreateLinkTokenInput
  ): Promise<LinkTokenResult> {
    const countryCodes = resolveCountryCodes(input.countryCodes);
    const response = await client.linkTokenCreate({
      user: { client_user_id: input.userId },
      client_name: BRAND.name.slice(0, 30),
      products,
      ...(optionalProducts ? { optional_products: optionalProducts } : {}),
      country_codes: countryCodes,
      language: "en",
      redirect_uri: input.redirectUri ?? defaultRedirectUri(),
      webhook: input.webhookUrl ?? defaultWebhookUrl(),
    });

    return {
      linkToken: response.data.link_token,
      expiration: response.data.expiration,
    };
  }

  async function createUpdateLinkToken(
    accessToken: string,
    input: CreateLinkTokenInput
  ): Promise<LinkTokenResult> {
    const countryCodes = resolveCountryCodes(input.countryCodes);
    const response = await client.linkTokenCreate({
      user: { client_user_id: input.userId },
      client_name: BRAND.name.slice(0, 30),
      country_codes: countryCodes,
      language: "en",
      access_token: accessToken,
      redirect_uri: input.redirectUri ?? defaultRedirectUri(),
      webhook: input.webhookUrl ?? defaultWebhookUrl(),
    });

    return {
      linkToken: response.data.link_token,
      expiration: response.data.expiration,
    };
  }

  async function exchangePublicToken(
    publicToken: string
  ): Promise<ExchangeResult> {
    const exchange = await client.itemPublicTokenExchange({
      public_token: publicToken,
    });
    const accessToken = exchange.data.access_token;
    const providerConnectionId = exchange.data.item_id;
    const metadata = await fetchItemMetadata(
      client,
      accessToken,
      DEFAULT_COUNTRY_CODES
    );
    const accountsResponse = await client.accountsGet({
      access_token: accessToken,
    });

    const institution = {
      id: metadata.institutionId ?? undefined,
      name: metadata.institutionName ?? undefined,
    };

    return {
      providerConnectionId,
      accessToken,
      accounts: accountsResponse.data.accounts.map((account) =>
        normalizeAccount(asPlaidAccount(account), institution)
      ),
      institution:
        institution.id || institution.name ? institution : undefined,
    };
  }

  async function syncAccounts(
    accessToken: string
  ): Promise<SyncAccountsResult> {
    const metadata = await fetchItemMetadata(
      client,
      accessToken,
      DEFAULT_COUNTRY_CODES
    );
    const response = await client.accountsGet({ access_token: accessToken });
    const institution = {
      id: metadata.institutionId ?? undefined,
      name: metadata.institutionName ?? undefined,
    };

    return {
      accounts: response.data.accounts.map((account) =>
        normalizeAccount(asPlaidAccount(account), institution)
      ),
    };
  }

  async function getAccounts(
    accessToken: string
  ): Promise<NormalizedAccount[]> {
    const result = await syncAccounts(accessToken);
    return result.accounts;
  }

  async function syncTransactions(
    accessToken: string,
    cursor?: string | null
  ): Promise<SyncTransactionsResult> {
    const response = await client.transactionsSync({
      access_token: accessToken,
      cursor: cursor || undefined,
      count: 500,
    });

    return {
      added: response.data.added.map((tx) =>
        normalizeTransaction(asPlaidTransaction(tx))
      ),
      modified: response.data.modified.map((tx) =>
        normalizeTransaction(asPlaidTransaction(tx))
      ),
      removed: response.data.removed.flatMap((tx) =>
        tx.transaction_id
          ? [{ providerTransactionId: tx.transaction_id }]
          : []
      ),
      nextCursor: response.data.next_cursor || null,
      hasMore: response.data.has_more,
    };
  }

  async function revokeConnection(accessToken: string): Promise<void> {
    await client.itemRemove({ access_token: accessToken });
  }

  return {
    provider: "plaid",
    createLinkToken,
    createUpdateLinkToken,
    exchangePublicToken,
    syncAccounts,
    getAccounts,
    syncTransactions,
    revokeConnection,
    removeItem: revokeConnection,
  };
}

/** User-facing adapter helpers matching the v1 Open Banking contract. */
export async function createLinkToken(input: {
  userId: string;
  redirectUri?: string;
}): Promise<LinkTokenResult> {
  return createPlaidAdapter().createLinkToken(input);
}

export async function createUpdateLinkToken(input: {
  userId: string;
  accessToken: string;
}): Promise<LinkTokenResult> {
  return createPlaidAdapter().createUpdateLinkToken(input.accessToken, {
    userId: input.userId,
  });
}

export async function exchangePublicToken(publicToken: string): Promise<{
  providerConnectionId: string;
  accessToken: string;
  institution?: { id?: string; name?: string };
}> {
  const result = await createPlaidAdapter().exchangePublicToken(publicToken);
  return {
    providerConnectionId: result.providerConnectionId,
    accessToken: result.accessToken,
    institution: result.institution,
  };
}

export async function getAccounts(
  accessToken: string
): Promise<NormalizedAccount[]> {
  return createPlaidAdapter().getAccounts(accessToken);
}

export async function syncTransactions(
  accessToken: string,
  cursor?: string | null
): Promise<{
  added: SyncTransactionsResult["added"];
  modified: SyncTransactionsResult["modified"];
  removed: string[];
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const result = await createPlaidAdapter().syncTransactions(
    accessToken,
    cursor
  );
  return {
    added: result.added,
    modified: result.modified,
    removed: result.removed.map((tx) => tx.providerTransactionId),
    nextCursor: result.nextCursor,
    hasMore: result.hasMore,
  };
}

export async function removeItem(accessToken: string): Promise<void> {
  return createPlaidAdapter().removeItem(accessToken);
}
