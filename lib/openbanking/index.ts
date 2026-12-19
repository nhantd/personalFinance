import { isPlaidConfigured } from "@/lib/openbanking/config";
import { createPlaidAdapter, OpenBankingConfigError } from "@/lib/openbanking/plaid";
import type { OpenBankingProviderAdapter } from "@/lib/openbanking/provider";

export type { OpenBankingProviderAdapter, CreateLinkTokenInput } from "@/lib/openbanking/provider";
export type {
  ExchangeResult,
  LinkTokenResult,
  NormalizedAccount,
  NormalizedTransaction,
  SyncAccountsResult,
  SyncTransactionsResult,
} from "@/lib/openbanking/types";
export {
  isPlaidConfigured,
  isOpenBankingEncryptionConfigured,
  getPlaidConfig,
  getCronSecret,
} from "@/lib/openbanking/config";
export { encryptAccessToken, decryptAccessToken } from "@/lib/openbanking/crypto";

let cachedProvider: OpenBankingProviderAdapter | null = null;

export function getOpenBankingProvider(): OpenBankingProviderAdapter {
  if (!isPlaidConfigured()) {
    throw new OpenBankingConfigError();
  }

  if (!cachedProvider) {
    cachedProvider = createPlaidAdapter();
  }

  return cachedProvider;
}
