import type { Account, Currency } from "@/lib/types/database";
import { convertWithRates } from "@/lib/fx/exchange";

/** Plaid account types/subtypes that are investments or pensions, not spendable cash. */
const INVESTMENT_ACCOUNT_MARKERS = [
  "investment",
  "brokerage",
  "pension",
  "retirement",
  "401k",
  "403b",
  "ira",
  "isa",
  "sipp",
  "stocks",
  "mutual fund",
  "mutual_fund",
  "crypto",
];

export function isLiabilityAccount(account: Pick<Account, "account_type">): boolean {
  const type = (account.account_type ?? "").toLowerCase();
  return type.includes("credit") || type.includes("loan") || type.includes("mortgage");
}

export function isInvestmentAccount(account: Pick<Account, "account_type">): boolean {
  const type = (account.account_type ?? "").toLowerCase();
  return INVESTMENT_ACCOUNT_MARKERS.some((marker) => type.includes(marker));
}

export function isCashAccount(account: Pick<Account, "account_type">): boolean {
  return !isLiabilityAccount(account) && !isInvestmentAccount(account);
}

export function accountCashBalance(account: Account): number | null {
  if (!isCashAccount(account)) return null;
  if (account.current_balance == null || Number.isNaN(Number(account.current_balance))) {
    return null;
  }
  return Number(account.current_balance);
}

export function sumAccountCash(
  accounts: Account[],
  currency: Currency,
  rates?: Record<string, number>,
  rateBase?: Currency
): { total: number; accountsWithBalance: number } {
  let total = 0;
  let accountsWithBalance = 0;

  for (const account of accounts) {
    const balance = accountCashBalance(account);
    if (balance == null) continue;
    accountsWithBalance += 1;
    if (rates && rateBase) {
      total += convertWithRates(balance, account.currency, currency, rates, rateBase);
    } else {
      total += balance;
    }
  }

  return { total, accountsWithBalance };
}
