import type { Account, Currency } from "@/lib/types/database";
import { convertWithRates } from "@/lib/fx/exchange";
import {
  classifyAccountBucket,
  isCashLikeAccount,
  isInvestmentAccount,
  isLiabilityAccount,
} from "@/lib/finance/account-classification";

export {
  classifyAccountBucket,
  isCashLikeAccount,
  isInvestmentAccount,
  isLiabilityAccount,
} from "@/lib/finance/account-classification";

export function isCashAccount(account: Pick<Account, "account_type">): boolean {
  return isCashLikeAccount(account);
}

export function accountCashBalance(account: Account): number | null {
  if (!isCashAccount(account)) return null;
  if (account.current_balance == null || Number.isNaN(Number(account.current_balance))) {
    return null;
  }
  return Number(account.current_balance);
}

export function accountInvestmentBalance(account: Account): number | null {
  if (!isInvestmentAccount(account)) return null;
  if (account.current_balance == null || Number.isNaN(Number(account.current_balance))) {
    return null;
  }
  return Number(account.current_balance);
}

export function accountLiabilityBalance(account: Account): number | null {
  if (!isLiabilityAccount(account)) return null;
  if (account.current_balance == null || Number.isNaN(Number(account.current_balance))) {
    return null;
  }
  return Number(account.current_balance);
}

function sumBalances(
  accounts: Account[],
  currency: Currency,
  pick: (account: Account) => number | null,
  rates?: Record<string, number>,
  rateBase?: Currency
): { total: number; accountsWithBalance: number } {
  let total = 0;
  let accountsWithBalance = 0;

  for (const account of accounts) {
    const balance = pick(account);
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

export function sumAccountCash(
  accounts: Account[],
  currency: Currency,
  rates?: Record<string, number>,
  rateBase?: Currency
): { total: number; accountsWithBalance: number } {
  return sumBalances(accounts, currency, accountCashBalance, rates, rateBase);
}

export function sumAccountInvestments(
  accounts: Account[],
  currency: Currency,
  rates?: Record<string, number>,
  rateBase?: Currency
): { total: number; accountsWithBalance: number } {
  return sumBalances(accounts, currency, accountInvestmentBalance, rates, rateBase);
}

export function sumAccountLiabilities(
  accounts: Account[],
  currency: Currency,
  rates?: Record<string, number>,
  rateBase?: Currency
): { total: number; accountsWithBalance: number } {
  return sumBalances(
    accounts,
    currency,
    (account) => {
      const balance = accountLiabilityBalance(account);
      return balance == null ? null : Math.abs(balance);
    },
    rates,
    rateBase
  );
}
