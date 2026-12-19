import type { RecurringSeriesCandidate } from "@/lib/finance/recurring";
import { detectRecurringSeries } from "@/lib/finance/recurring";
import { merchantKey } from "@/lib/openbanking/normalize";
import type { Transaction } from "@/lib/types/database";

const VARIABLE_LOOKBACK_DAYS = 90;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

export function detectionTransactions(transactions: Transaction[]) {
  return transactions.map((tx) => ({
    date: tx.date,
    amount: Number(tx.amount),
    description: tx.description,
    merchant_name: tx.merchant_name,
    is_income: tx.is_income,
    category: tx.category,
    currency: tx.currency,
    pending: tx.pending,
    is_internal_transfer: tx.is_internal_transfer,
  }));
}

export function detectSeries(transactions: Transaction[]): RecurringSeriesCandidate[] {
  return detectRecurringSeries(detectionTransactions(transactions));
}

export function averageDailyVariableSpend(transactions: Transaction[]): number {
  const series = detectSeries(transactions);
  const recurringKeys = new Set(series.map((item) => item.merchantKey));
  const start = daysAgoIso(VARIABLE_LOOKBACK_DAYS);
  const end = todayIso();

  let total = 0;
  for (const tx of transactions) {
    if (tx.is_income || tx.pending || tx.is_internal_transfer) continue;
    if (tx.date < start || tx.date > end) continue;
    const key = merchantKey(tx.merchant_name || tx.description);
    if (key && recurringKeys.has(key)) continue;
    total += Math.abs(Number(tx.amount) || 0);
  }

  return Math.round((total / VARIABLE_LOOKBACK_DAYS) * 100) / 100;
}

export function monthlyEssentialSpend(transactions: Transaction[]): number {
  const start = daysAgoIso(VARIABLE_LOOKBACK_DAYS);
  const end = todayIso();
  let spend = 0;

  for (const tx of transactions) {
    if (tx.is_income || tx.pending || tx.is_internal_transfer) continue;
    if (tx.date < start || tx.date > end) continue;
    spend += Math.abs(Number(tx.amount) || 0);
  }

  return Math.round((spend / 3) * 100) / 100;
}

export function periodBounds(kind: "weekly" | "monthly"): {
  start: string;
  end: string;
  priorStart: string;
  priorEnd: string;
} {
  const end = new Date();
  const start = new Date(end);
  if (kind === "weekly") {
    start.setUTCDate(start.getUTCDate() - 6);
  } else {
    start.setUTCDate(1);
  }

  const durationMs = end.getTime() - start.getTime();
  const priorEnd = new Date(start.getTime() - 86_400_000);
  const priorStart = new Date(priorEnd.getTime() - durationMs);

  return {
    start: start.toISOString().slice(0, 10),
    end: end.toISOString().slice(0, 10),
    priorStart: priorStart.toISOString().slice(0, 10),
    priorEnd: priorEnd.toISOString().slice(0, 10),
  };
}

export function inRange(date: string, start: string, end: string): boolean {
  const value = date.slice(0, 10);
  return value >= start && value <= end;
}
