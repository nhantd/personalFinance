import { describe, expect, it } from "vitest";
import {
  countsTowardCashFlow,
  isCountableIncome,
  isSpendableExpense,
} from "@/lib/finance/cash-flow";
import { computeSummaryWithFx } from "@/lib/finance/aggregates";
import type { Transaction } from "@/lib/types/database";

function tx(
  overrides: Partial<Transaction> & Pick<Transaction, "id" | "amount" | "category" | "is_income">
): Transaction {
  return {
    user_id: "u1",
    account_id: "a1",
    statement_id: null,
    date: "2026-03-01",
    description: "Example",
    currency: "GBP",
    source: "open_banking",
    provider_transaction_id: null,
    merchant_name: null,
    pending: false,
    is_internal_transfer: false,
    dedupe_hash: null,
    created_at: "2026-03-01T00:00:00Z",
    ...overrides,
  };
}

describe("countsTowardCashFlow", () => {
  it("excludes pending, internal transfers, transfer, and loan categories", () => {
    expect(
      countsTowardCashFlow({
        pending: true,
        is_internal_transfer: false,
        category: "dining",
      })
    ).toBe(false);
    expect(
      countsTowardCashFlow({
        pending: false,
        is_internal_transfer: true,
        category: "dining",
      })
    ).toBe(false);
    expect(
      countsTowardCashFlow({
        pending: false,
        is_internal_transfer: false,
        category: "transfer",
      })
    ).toBe(false);
    expect(
      countsTowardCashFlow({
        pending: false,
        is_internal_transfer: false,
        category: "loan",
      })
    ).toBe(false);
    expect(
      countsTowardCashFlow({
        pending: false,
        is_internal_transfer: false,
        category: "dining",
      })
    ).toBe(true);
  });
});

describe("computeSummaryWithFx cash-flow exclusions", () => {
  it("excludes transfers and credit-card payments from spent/income/surplus", () => {
    const transactions = [
      tx({
        id: "1",
        amount: 50,
        category: "dining",
        is_income: false,
        description: "Cafe",
      }),
      tx({
        id: "2",
        amount: 7967,
        category: "transfer",
        is_income: false,
        description: "Transfer to savings",
      }),
      tx({
        id: "3",
        amount: 2078.5,
        category: "loan",
        is_income: false,
        description: "AUTOMATIC PAYMENT - THANK YOU",
      }),
      tx({
        id: "4",
        amount: 2000,
        category: "income",
        is_income: true,
        description: "Salary",
      }),
      tx({
        id: "5",
        amount: 100,
        category: "transfer",
        is_income: true,
        description: "Transfer in",
        is_internal_transfer: true,
      }),
    ];

    const summary = computeSummaryWithFx(transactions, "GBP");

    expect(summary.totalOutflows).toBe(50);
    expect(summary.totalIncome).toBe(2000);
    expect(summary.surplus).toBe(1950);
    expect(summary.byCategory.map((c) => c.category)).toEqual(["dining"]);
    expect(isSpendableExpense(transactions[1])).toBe(false);
    expect(isCountableIncome(transactions[4])).toBe(false);
  });
});
