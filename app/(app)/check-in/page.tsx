import { createClient } from "@/lib/supabase/server";
import { CheckInClient } from "@/components/cfo/check-in-client";
import { buildCheckinPayload } from "@/lib/cfo/checkin";
import { detectSeries, inRange, monthlyEssentialSpend, periodBounds } from "@/lib/cfo/metrics";
import { sumAccountCash } from "@/lib/finance/cash";
import { emergencyFundRunway } from "@/lib/finance/runway";
import { createFxContext } from "@/lib/finance/fx-context";
import { getBaseCurrency, getUserProfile } from "@/lib/finance/profile";
import { upcomingUkKeyDates } from "@/lib/uk/calendar";
import type { Account, Transaction } from "@/lib/types/database";
import type { CheckInViewModel } from "@/components/cfo/check-in-client";

function summarisePeriod(transactions: Transaction[], start: string, end: string) {
  let income = 0;
  let spend = 0;
  const byCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.pending || tx.is_internal_transfer) continue;
    if (!inRange(tx.date, start, end)) continue;
    const amount = Math.abs(Number(tx.amount) || 0);
    if (tx.is_income) {
      income += amount;
      continue;
    }
    spend += amount;
    byCategory.set(tx.category, (byCategory.get(tx.category) ?? 0) + amount);
  }

  return {
    income,
    spend,
    surplus: income - spend,
    byCategory: [...byCategory.entries()].map(([category, amount]) => ({
      category,
      amount,
    })),
  };
}

export default async function CheckInPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profile = await getUserProfile(supabase, user!.id);
  const baseCurrency = getBaseCurrency(profile);

  const [{ data: transactions }, { data: accounts }] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user!.id)
      .order("date", { ascending: false }),
    supabase
      .from("accounts")
      .select("*")
      .eq("user_id", user!.id)
      .order("created_at", { ascending: true }),
  ]);

  const txList = (transactions ?? []) as Transaction[];
  const accountList = (accounts ?? []) as Account[];
  const fx = await createFxContext(baseCurrency, [
    ...txList.map((t) => t.currency),
    ...accountList.map((a) => a.currency),
  ]);

  const cash = sumAccountCash(accountList, baseCurrency, fx.rates, baseCurrency);
  const recurring = detectSeries(txList);
  const runway = emergencyFundRunway(cash.total, monthlyEssentialSpend(txList));
  const ukDates = upcomingUkKeyDates(new Date().toISOString().slice(0, 10));

  const weeklyBounds = periodBounds("weekly");
  const monthlyBounds = periodBounds("monthly");

  const weekly = buildCheckinPayload({
    transactions: txList.filter((tx) => inRange(tx.date, weeklyBounds.start, weeklyBounds.end)),
    recurring,
    balances: { cash: cash.total, currency: baseCurrency },
    priorPeriod: summarisePeriod(txList, weeklyBounds.priorStart, weeklyBounds.priorEnd),
    runway: Number.isFinite(runway) ? runway : null,
    ukDates,
    periodStart: weeklyBounds.start,
    periodEnd: weeklyBounds.end,
  });

  const monthly = buildCheckinPayload({
    transactions: txList.filter((tx) => inRange(tx.date, monthlyBounds.start, monthlyBounds.end)),
    recurring,
    balances: { cash: cash.total, currency: baseCurrency },
    priorPeriod: summarisePeriod(txList, monthlyBounds.priorStart, monthlyBounds.priorEnd),
    runway: Number.isFinite(runway) ? runway : null,
    ukDates,
    periodStart: monthlyBounds.start,
    periodEnd: monthlyBounds.end,
  });

  const row: CheckInViewModel = {
    weekly,
    monthly,
    hasTransactions: txList.length > 0,
    hasCashBalances: cash.accountsWithBalance > 0,
  };

  const { data: existingCheckin } = await supabase
    .from("checkins")
    .select("id")
    .eq("user_id", user!.id)
    .eq("kind", "monthly")
    .eq("period_start", monthlyBounds.start)
    .eq("period_end", monthlyBounds.end)
    .maybeSingle();

  if (existingCheckin?.id) {
    await supabase
      .from("checkins")
      .update({ payload: row, opened_at: new Date().toISOString() })
      .eq("id", existingCheckin.id);
  } else {
    await supabase.from("checkins").insert({
      user_id: user!.id,
      period_start: monthlyBounds.start,
      period_end: monthlyBounds.end,
      kind: "monthly",
      payload: row,
      opened_at: new Date().toISOString(),
    });
  }

  return <CheckInClient payload={row} />;
}
