import type {
  ExchangeResult,
  LinkTokenResult,
  OpenBankingProvider,
  SyncAccountsResult,
  SyncTransactionsResult,
} from "@/lib/openbanking/types";

export interface CreateLinkTokenInput {
  userId: string;
  redirectUri?: string;
  webhookUrl?: string;
  countryCodes?: string[];
}

export interface OpenBankingProviderAdapter {
  readonly provider: OpenBankingProvider;

  createLinkToken(input: CreateLinkTokenInput): Promise<LinkTokenResult>;

  exchangePublicToken(publicToken: string): Promise<ExchangeResult>;

  syncAccounts(accessToken: string): Promise<SyncAccountsResult>;

  syncTransactions(
    accessToken: string,
    cursor?: string | null
  ): Promise<SyncTransactionsResult>;

  revokeConnection(accessToken: string): Promise<void>;

  createUpdateLinkToken(
    accessToken: string,
    input: CreateLinkTokenInput
  ): Promise<LinkTokenResult>;
}
