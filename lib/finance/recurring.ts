import type { Transaction } from "@/lib/types/database";
import { normalizeMerchantKey } from "@/lib/finance/aggregates";

export type RecurringCadence = "weekly" | "monthly" | "yearly";

export interface RecurringCharge {
  key: string;
  label: string;
  monthlyAmount: number;
  annualisedAmount: number;
  occurrences: number;
  lastDate: string;
  cadence: RecurringCadence;
}

const SUBSCRIPTION_HINTS = [
  "netflix",
  "spotify",
  "disney",
  "prime",
  "apple",
  "google",
  "youtube",
  "amazon prime",
  "icloud",
  "dropbox",
  "adobe",
  "microsoft",
  "gym",
  "fitness",
  "subscription",
  "now tv",
  "hulu",
];

function daysBetween(a: string, b: string): number {
  const start = new Date(`${a}T00:00:00`).getTime();
  const end = new Date(`${b}T00:00:00`).getTime();
  return Math.round(Math.abs(end - start) / 86_400_000);
}

function inferCadence(dates: string[]): RecurringCadence {
  if (dates.length < 2) return "monthly";
  const sorted = [...dates].sort();
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    gaps.push(daysBetween(sorted[i - 1], sorted[i]));
  }
  const median = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] ?? 30;
  if (median <= 10) return "weekly";
  if (median >= 300) return "yearly";
  return "monthly";
}

function toMonthly(amount: number, cadence: RecurringCadence): number {
  if (cadence === "weekly") return (amount * 52) / 12;
  if (cadence === "yearly") return amount / 12;
  return amount;
}

function looksLikeSubscription(tx: Transaction): boolean {
  if (tx.category === "subscriptions") return true;
  const haystack = `${tx.description} ${tx.category}`.toLowerCase();
  return SUBSCRIPTION_HINTS.some((hint) => haystack.includes(hint));
}

export function detectSubscriptions(transactions: Transaction[]): RecurringCharge[] {
  const groups = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (tx.is_income) continue;
    const key = normalizeMerchantKey(tx.description);
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  const charges: RecurringCharge[] = [];

  for (const [key, items] of groups) {
    const recurring = items.length >= 2 || items.some(looksLikeSubscription);
    if (!recurring) continue;

    const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
    const last = sorted[sorted.length - 1];
    const amounts = sorted.map((t) => Math.abs(Number(t.amount)));
    const typical = amounts.reduce((sum, n) => sum + n, 0) / amounts.length;
    const cadence = inferCadence(sorted.map((t) => t.date));
    const monthlyAmount = toMonthly(typical, cadence);

    charges.push({
      key,
      label: last.description,
      monthlyAmount,
      annualisedAmount: monthlyAmount * 12,
      occurrences: items.length,
      lastDate: last.date,
      cadence,
    });
  }

  return charges.sort((a, b) => b.monthlyAmount - a.monthlyAmount);
}

export function totalMonthlySubscriptions(charges: RecurringCharge[]): number {
  return charges.reduce((sum, charge) => sum + charge.monthlyAmount, 0);
}
