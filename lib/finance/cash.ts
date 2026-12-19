import type { Account, Currency } from "@/lib/types/database";
import { convertWithRates } from "@/lib/fx/exchange";

export function isCashAccount(account: Account): boolean {
  const type = (account.account_type ?? "").toLowerCase();
  return !type.includes("credit") && !type.includes("loan");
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
