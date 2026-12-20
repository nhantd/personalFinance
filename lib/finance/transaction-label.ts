import type { Transaction } from "@/lib/types/database";

/** Prefer merchant name, then description, with a non-empty fallback for UI. */
export function transactionDisplayName(
  tx: Pick<Transaction, "description" | "merchant_name">
): string {
  const merchant = tx.merchant_name?.trim();
  if (merchant) return merchant;
  const description = tx.description?.trim();
  if (description) return description;
  return "Transaction";
}
