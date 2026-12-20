import type { Account } from "@/lib/types/database";

export type AccountBucket = "cash" | "investment" | "liability";

const INVESTMENT_TOKENS = [
  "investment",
  "brokerage",
  "isa",
  "sipp",
  "pension",
  "lisa",
  "401k",
  "403b",
  "457b",
  "ira",
  "roth",
  "retirement",
  "mutual fund",
  "mutual_fund",
  "stock plan",
  "stocks",
  "crypto",
] as const;

const LIABILITY_TOKENS = [
  "credit",
  "credit card",
  "loan",
  "mortgage",
  "student",
  "auto",
  "line of credit",
  "overdraft",
] as const;

function normalizeType(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function matchesToken(type: string, tokens: readonly string[]): boolean {
  if (!type) return false;
  return tokens.some((token) => type === token || type.includes(token));
}

/** Classify a linked bank account for cash / investments / liabilities UI. */
export function classifyAccountBucket(
  account: Pick<Account, "account_type"> | { account_type?: string | null }
): AccountBucket {
  const type = normalizeType(account.account_type);

  if (matchesToken(type, LIABILITY_TOKENS)) return "liability";
  if (matchesToken(type, INVESTMENT_TOKENS)) return "investment";

  return "cash";
}

export function isInvestmentAccount(
  account: Pick<Account, "account_type"> | { account_type?: string | null }
): boolean {
  return classifyAccountBucket(account) === "investment";
}

export function isLiabilityAccount(
  account: Pick<Account, "account_type"> | { account_type?: string | null }
): boolean {
  return classifyAccountBucket(account) === "liability";
}

export function isCashLikeAccount(
  account: Pick<Account, "account_type"> | { account_type?: string | null }
): boolean {
  return classifyAccountBucket(account) === "cash";
}

export function groupAccountsByBucket<T extends Pick<Account, "account_type">>(
  accounts: T[]
): Record<AccountBucket, T[]> {
  const groups: Record<AccountBucket, T[]> = {
    cash: [],
    investment: [],
    liability: [],
  };

  for (const account of accounts) {
    groups[classifyAccountBucket(account)].push(account);
  }

  return groups;
}

export function investmentSubtypeLabel(accountType: string | null | undefined): string {
  const type = normalizeType(accountType);
  if (!type) return "Investment";
  if (type.includes("isa") && type.includes("lisa")) return "LISA";
  if (type === "isa" || type.includes("isa")) return "ISA";
  if (type === "sipp" || type.includes("sipp")) return "SIPP";
  if (type.includes("pension")) return "Pension";
  if (type.includes("brokerage")) return "Brokerage";
  if (type.includes("401k")) return "401(k)";
  if (type.includes("ira")) return "IRA";
  if (type.includes("roth")) return "Roth";
  if (type.includes("retirement")) return "Retirement";
  if (type.includes("investment")) return "Investment";
  return accountType ?? "Investment";
}
