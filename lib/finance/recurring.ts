import { merchantKey, normalizeMerchantName } from "@/lib/openbanking/normalize";
import type { RecurringCadence, RecurringKind } from "@/lib/types/database";

export interface RecurringDetectionTx {
  date: string;
  amount: number;
  description: string;
  merchant_name?: string | null;
  is_income?: boolean;
  category?: string | null;
  currency?: string | null;
  pending?: boolean;
  is_internal_transfer?: boolean;
}

export interface RecurringSeriesCandidate {
  merchantKey: string;
  displayName: string;
  cadence: RecurringCadence;
  avgAmount: number;
  lastAmount: number;
  currency: string;
  nextExpectedDate: string;
  kind: RecurringKind;
  lastSeenDate: string;
  occurrenceCount: number;
}

const SUBSCRIPTION_HINTS = [
  "netflix",
  "spotify",
  "disney",
  "apple",
  "amazon prime",
  "youtube",
  "icloud",
  "google",
  "microsoft",
  "adobe",
  "dropbox",
  "now tv",
  "prime video",
  "gym",
  "puregym",
  "patreon",
];

const BILL_CATEGORIES = new Set([
  "rent-housing",
  "utilities",
  "loan",
  "insurance",
]);

function parseUtcDate(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`);
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(iso: string, days: number): string {
  const date = parseUtcDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return formatUtcDate(date);
}

function daysBetween(a: string, b: string): number {
  const ms = parseUtcDate(b).getTime() - parseUtcDate(a).getTime();
  return Math.round(ms / 86_400_000);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function amountsAreStable(amounts: number[], maxCv = 0.12, maxRelRange = 0.2): boolean {
  if (amounts.length < 2) return false;
  const abs = amounts.map((n) => Math.abs(n));
  const mean = abs.reduce((sum, n) => sum + n, 0) / abs.length;
  if (mean === 0) return false;

  const variance =
    abs.reduce((sum, n) => sum + (n - mean) ** 2, 0) / abs.length;
  const cv = Math.sqrt(variance) / mean;
  const min = Math.min(...abs);
  const max = Math.max(...abs);
  const relRange = (max - min) / mean;

  return cv <= maxCv || relRange <= maxRelRange;
}

function classifyCadence(medianGapDays: number): RecurringCadence | null {
  if (medianGapDays >= 5 && medianGapDays <= 9) return "weekly";
  if (medianGapDays >= 25 && medianGapDays <= 35) return "monthly";
  if (medianGapDays >= 350 && medianGapDays <= 380) return "annual";
  return null;
}

function minOccurrences(cadence: RecurringCadence): number {
  if (cadence === "weekly") return 3;
  if (cadence === "annual") return 2;
  return 3;
}

function expectedGapDays(cadence: RecurringCadence): number {
  if (cadence === "weekly") return 7;
  if (cadence === "annual") return 365;
  return 30;
}

function classifyKind(
  txs: RecurringDetectionTx[],
  displayName: string,
  cadence: RecurringCadence
): RecurringKind {
  const incomeCount = txs.filter((tx) => tx.is_income || tx.amount < 0).length;
  if (incomeCount >= Math.ceil(txs.length / 2)) return "income";

  const category = txs.find((tx) => tx.category)?.category ?? "";
  if (category === "subscriptions") return "subscription";
  if (BILL_CATEGORIES.has(category)) return "bill";

  const haystack = displayName.toLowerCase();
  if (SUBSCRIPTION_HINTS.some((hint) => haystack.includes(hint))) {
    return "subscription";
  }

  if (cadence === "weekly") return "subscription";
  return "bill";
}

function groupKey(tx: RecurringDetectionTx): string {
  return merchantKey(tx.merchant_name || tx.description) || "unknown";
}

export function detectRecurringSeries(
  transactions: RecurringDetectionTx[]
): RecurringSeriesCandidate[] {
  const eligible = transactions.filter(
    (tx) => !tx.pending && !tx.is_internal_transfer
  );

  const groups = new Map<string, RecurringDetectionTx[]>();
  for (const tx of eligible) {
    const key = groupKey(tx);
    const list = groups.get(key) ?? [];
    list.push(tx);
    groups.set(key, list);
  }

  const candidates: RecurringSeriesCandidate[] = [];

  for (const [key, group] of groups) {
    const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date));
    const uniqueByDate = new Map<string, RecurringDetectionTx>();
    for (const tx of sorted) {
      uniqueByDate.set(tx.date.slice(0, 10), tx);
    }
    const series = [...uniqueByDate.values()];
    if (series.length < 2) continue;

    const amounts = series.map((tx) => Math.abs(Number(tx.amount)));
    if (!amountsAreStable(amounts)) continue;

    const gaps: number[] = [];
    for (let i = 1; i < series.length; i++) {
      gaps.push(daysBetween(series[i - 1].date, series[i].date));
    }
    const medianGap = median(gaps);
    const cadence = classifyCadence(medianGap);
    if (!cadence) continue;
    if (series.length < minOccurrences(cadence)) continue;

    const last = series[series.length - 1];
    const displayName =
      normalizeMerchantName(last.merchant_name || last.description) || last.description;
    const avgAmount =
      amounts.reduce((sum, n) => sum + n, 0) / amounts.length;
    const lastAmount = Math.abs(Number(last.amount));
    const nextExpectedDate = addUtcDays(
      last.date,
      Math.round(medianGap) || expectedGapDays(cadence)
    );

    candidates.push({
      merchantKey: key,
      displayName,
      cadence,
      avgAmount: Math.round(avgAmount * 100) / 100,
      lastAmount: Math.round(lastAmount * 100) / 100,
      currency: last.currency || "GBP",
      nextExpectedDate,
      kind: classifyKind(series, displayName, cadence),
      lastSeenDate: last.date.slice(0, 10),
      occurrenceCount: series.length,
    });
  }

  return candidates.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function annualisedAmount(
  amount: number,
  cadence: RecurringCadence
): number {
  if (cadence === "weekly") return amount * 52;
  if (cadence === "monthly") return amount * 12;
  return amount;
}

/** Annual cost of detected subscriptions only. */
export function annualisedSubscriptionCost(
  series: Array<Pick<RecurringSeriesCandidate, "kind" | "avgAmount" | "cadence">>
): number {
  const total = series
    .filter((item) => item.kind === "subscription")
    .reduce((sum, item) => sum + annualisedAmount(item.avgAmount, item.cadence), 0);
  return Math.round(total * 100) / 100;
}

export function monthlyEquivalent(
  amount: number,
  cadence: RecurringCadence
): number {
  return annualisedAmount(amount, cadence) / 12;
}
