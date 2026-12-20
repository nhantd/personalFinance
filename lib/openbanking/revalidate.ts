import { revalidatePath } from "next/cache";

/** Invalidate app routes that show connected banks, balances, or synced txs. */
export function revalidateOpenBankingPaths() {
  revalidatePath("/accounts");
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/net-worth");
  revalidatePath("/check-in");
  revalidatePath("/forecast");
  revalidatePath("/subscriptions");
  revalidatePath("/goals");
}
