import type { Transaction } from "@/lib/types/database";

/** Categories that move money between the user's own accounts/debts, not true spend/earn. */
const NON_CASH_FLOW_CATEGORIES = new Set(["transfer", "loan"]);

/**
 * True when a transaction should count toward Income / Spent / Surplus totals.
 * Internal transfers and credit-card / loan repayments stay in history but are
 * excluded from spending aggregates so they are not double-counted.
 */
export function countsTowardCashFlow(
  tx: Pick<Transaction, "is_internal_transfer" | "category" | "pending">
): boolean {
  if (tx.pending) return false;
  if (tx.is_internal_transfer) return false;
  if (NON_CASH_FLOW_CATEGORIES.has(tx.category)) return false;
  return true;
}

export function isSpendableExpense(
  tx: Pick<Transaction, "is_income" | "is_internal_transfer" | "category" | "pending">
): boolean {
  return !tx.is_income && countsTowardCashFlow(tx);
}

export function isCountableIncome(
  tx: Pick<Transaction, "is_income" | "is_internal_transfer" | "category" | "pending">
): boolean {
  return tx.is_income && countsTowardCashFlow(tx);
}
