import type { SupabaseClient } from "@supabase/supabase-js";
import { detectRecurringSeries } from "@/lib/finance/recurring";

export async function refreshRecurringSeries(
  admin: SupabaseClient,
  userId: string
): Promise<void> {
  const { data, error } = await admin
    .from("transactions")
    .select(
      "date, amount, description, merchant_name, is_income, category, currency, pending, is_internal_transfer"
    )
    .eq("user_id", userId)
    .order("date", { ascending: true });

  if (error) throw new Error(error.message);

  const series = detectRecurringSeries(data ?? []);
  const now = new Date().toISOString();

  await admin.from("recurring_series").delete().eq("user_id", userId);

  if (series.length === 0) return;

  const { error: insertError } = await admin.from("recurring_series").insert(
    series.map((item) => ({
      user_id: userId,
      merchant_key: item.merchantKey,
      display_name: item.displayName,
      cadence: item.cadence,
      avg_amount: item.avgAmount,
      last_amount: item.lastAmount,
      currency: item.currency,
      next_expected_date: item.nextExpectedDate,
      kind: item.kind,
      status: "active",
      last_seen_date: item.lastSeenDate,
      occurrence_count: item.occurrenceCount,
      updated_at: now,
    }))
  );

  if (insertError) throw new Error(insertError.message);
}
