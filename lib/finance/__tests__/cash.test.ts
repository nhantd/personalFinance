import { describe, expect, it } from "vitest";
import {
  isCashAccount,
  isInvestmentAccount,
  isLiabilityAccount,
  sumAccountCash,
} from "@/lib/finance/cash";
import type { Account } from "@/lib/types/database";

function account(overrides: Partial<Account> & Pick<Account, "id" | "name">): Account {
  return {
    user_id: "u1",
    institution: null,
    currency: "GBP",
    current_balance: 1000,
    balance_as_of: null,
    connection_id: null,
    provider_account_id: null,
    account_type: "checking",
    available_balance: null,
    mask: null,
    created_at: "2026-03-01T00:00:00Z",
    ...overrides,
  };
}

describe("account classification", () => {
  it("treats depository accounts as cash", () => {
    expect(isCashAccount(account({ id: "1", name: "Current", account_type: "checking" }))).toBe(
      true
    );
    expect(isCashAccount(account({ id: "2", name: "Savings", account_type: "savings" }))).toBe(
      true
    );
  });

  it("excludes credit/loan and investment/pension accounts from cash", () => {
    expect(
      isLiabilityAccount(account({ id: "3", name: "Card", account_type: "credit card" }))
    ).toBe(true);
    expect(
      isInvestmentAccount(account({ id: "4", name: "ISA", account_type: "brokerage" }))
    ).toBe(true);
    expect(
      isInvestmentAccount(account({ id: "5", name: "SIPP", account_type: "pension" }))
    ).toBe(true);
    expect(isCashAccount(account({ id: "4", name: "ISA", account_type: "brokerage" }))).toBe(
      false
    );
    expect(isCashAccount(account({ id: "5", name: "SIPP", account_type: "pension" }))).toBe(
      false
    );
  });

  it("sums only cash balances", () => {
    const total = sumAccountCash(
      [
        account({ id: "1", name: "Current", current_balance: 500 }),
        account({
          id: "2",
          name: "Vanguard",
          account_type: "brokerage",
          current_balance: 10000,
        }),
        account({
          id: "3",
          name: "Card",
          account_type: "credit",
          current_balance: 200,
        }),
      ],
      "GBP"
    );

    expect(total).toEqual({ total: 500, accountsWithBalance: 1 });
  });
});
