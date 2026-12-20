export type OpenBankingProvider = "plaid" | "yapily";

export interface NormalizedAccount {
  providerAccountId: string;
  name: string;
  officialName?: string;
  mask?: string;
  type: string;
  subtype?: string;
  currency: string;
  currentBalance: number;
  availableBalance?: number;
  institutionId?: string;
  institutionName?: string;
}

export interface NormalizedTransaction {
  providerTransactionId: string;
  accountProviderId: string;
  date: string;
  authorizedDate?: string;
  name: string;
  merchantName?: string;
  /** Signed amount: positive = money leaving the account (Plaid convention). */
  amount: number;
  currency: string;
  pending: boolean;
  category?: string;
  detailedCategory?: string;
  paymentChannel?: string;
}

export interface LinkTokenResult {
  linkToken: string;
  expiration: string;
}

export interface ExchangeResult {
  providerConnectionId: string;
  accessToken: string;
  accounts: NormalizedAccount[];
  institution?: {
    id?: string;
    name?: string;
  };
}

export interface SyncAccountsResult {
  accounts: NormalizedAccount[];
}

export interface SyncTransactionsResult {
  added: NormalizedTransaction[];
  modified: NormalizedTransaction[];
  removed: { providerTransactionId: string }[];
  nextCursor: string | null;
  hasMore: boolean;
}
