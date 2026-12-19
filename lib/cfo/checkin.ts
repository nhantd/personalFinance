import type { RecurringSeriesCandidate } from "@/lib/finance/recurring";
import type { UkKeyDate } from "@/lib/uk/calendar";

export interface CheckinTransaction {
  date: string;
  amount: number;
  description: string;
  category?: string | null;
  is_income?: boolean;
  merchant_name?: string | null;
  is_internal_transfer?: boolean;
  pending?: boolean;
}

export interface CheckinBalances {
  cash: number;
  currency?: string;
}

export interface CheckinPriorPeriod {
  income: number;
  spend: number;
  surplus: number;
  byCategory?: { category: string; amount: number }[];
}

export interface BuildCheckinPayloadInput {
  transactions: CheckinTransaction[];
  recurring: Array<
    Pick<RecurringSeriesCandidate, "displayName" | "avgAmount" | "cadence" | "kind">
  >;
  balances: CheckinBalances;
  priorPeriod: CheckinPriorPeriod;
  runway: number | null;
  ukDates: UkKeyDate[];
  periodStart?: string;
  periodEnd?: string;
}

export interface CheckinTopChange {
  category: string;
  current: number;
  prior: number;
  delta: number;
}

export interface CheckinPayload {
  periodStart: string | null;
  periodEnd: string | null;
  income: number;
  spend: number;
  surplus: number;
  priorIncome: number;
  priorSpend: number;
  priorSurplus: number;
  spendDelta: number;
  spendDeltaPct: number | null;
  topChanges: CheckinTopChange[];
  subscriptions: { name: string; amount: number; cadence: string }[];
  runwayMonths: number | null;
  cashBalance: number;
  currency: string;
  upcomingUkDates: UkKeyDate[];
  headline: string;
}

function isIncome(tx: CheckinTransaction): boolean {
  if (typeof tx.is_income === "boolean") return tx.is_income;
  return tx.amount < 0;
}

function absAmount(tx: CheckinTransaction): number {
  return Math.abs(Number(tx.amount) || 0);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function summarize(transactions: CheckinTransaction[]): {
  income: number;
  spend: number;
  byCategory: Map<string, number>;
} {
  let income = 0;
  let spend = 0;
  const byCategory = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.pending || tx.is_internal_transfer) continue;
    const amount = absAmount(tx);
    if (isIncome(tx)) {
      income += amount;
      continue;
    }
    spend += amount;
    const category = tx.category || "other";
    byCategory.set(category, (byCategory.get(category) ?? 0) + amount);
  }

  return { income, spend, byCategory };
}

export function buildCheckinPayload(
  input: BuildCheckinPayloadInput
): CheckinPayload {
  const current = summarize(input.transactions);
  const surplus = current.income - current.spend;
  const priorSpend = input.priorPeriod.spend;
  const spendDelta = current.spend - priorSpend;
  const spendDeltaPct =
    priorSpend === 0 ? null : round2((spendDelta / priorSpend) * 100);

  const priorByCategory = new Map(
    (input.priorPeriod.byCategory ?? []).map((row) => [row.category, row.amount])
  );
  const categories = new Set([
    ...current.byCategory.keys(),
    ...priorByCategory.keys(),
  ]);

  const topChanges: CheckinTopChange[] = [...categories]
    .map((category) => {
      const currentAmount = current.byCategory.get(category) ?? 0;
      const priorAmount = priorByCategory.get(category) ?? 0;
      return {
        category,
        current: round2(currentAmount),
        prior: round2(priorAmount),
        delta: round2(currentAmount - priorAmount),
      };
    })
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 5);

  const subscriptions = input.recurring
    .filter((item) => item.kind === "subscription")
    .map((item) => ({
      name: item.displayName,
      amount: item.avgAmount,
      cadence: item.cadence,
    }));

  const dates = input.transactions.map((tx) => tx.date.slice(0, 10)).sort();
  const periodStart = input.periodStart ?? dates[0] ?? null;
  const periodEnd = input.periodEnd ?? dates[dates.length - 1] ?? null;

  let headline: string;
  if (surplus >= 0) {
    headline = `You had a surplus of ${round2(surplus).toFixed(2)} this period.`;
  } else {
    headline = `Spending exceeded income by ${round2(Math.abs(surplus)).toFixed(2)} this period.`;
  }

  if (spendDeltaPct !== null) {
    const direction = spendDelta > 0 ? "up" : spendDelta < 0 ? "down" : "flat";
    headline += ` Spend is ${direction} ${Math.abs(spendDeltaPct).toFixed(1)}% versus the prior period.`;
  }

  return {
    periodStart,
    periodEnd,
    income: round2(current.income),
    spend: round2(current.spend),
    surplus: round2(surplus),
    priorIncome: round2(input.priorPeriod.income),
    priorSpend: round2(priorSpend),
    priorSurplus: round2(input.priorPeriod.surplus),
    spendDelta: round2(spendDelta),
    spendDeltaPct,
    topChanges,
    subscriptions,
    runwayMonths: input.runway,
    cashBalance: round2(input.balances.cash),
    currency: input.balances.currency ?? "GBP",
    upcomingUkDates: input.ukDates,
    headline,
  };
}
