import type { Account, Currency, Transaction } from "@/lib/types/database";
import { computeSummaryWithFx, filterTransactionsByPeriod } from "@/lib/finance/aggregates";
import { detectSubscriptions, totalMonthlySubscriptions } from "@/lib/finance/recurring";
import { averageMonthlySpend, computeRunway } from "@/lib/finance/runway";
import { sumAccountCash } from "@/lib/finance/cash";
import { getUpcomingUkKeyDates, type UkKeyDate } from "@/lib/uk/calendar";

export interface CheckinPeriodSummary {
  label: string;
  start: string;
  end: string;
  income: number;
  spend: number;
  surplus: number;
  priorIncome: number;
  priorSpend: number;
  priorSurplus: number;
}

export interface CheckinPayload {
  currency: Currency;
  weekly: CheckinPeriodSummary;
  monthly: CheckinPeriodSummary;
  subscriptionsMonthly: number;
  subscriptionsAnnualised: number;
  cash: number;
  runwayMonths: number | null;
  ukKeyDates: UkKeyDate[];
  hasTransactions: boolean;
  hasCashBalances: boolean;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function periodBounds(now: Date, days: number): { start: string; end: string; priorStart: string; priorEnd: string } {
  const end = isoDate(now);
  const startDate = addDays(now, -(days - 1));
  const start = isoDate(startDate);
  const priorEnd = isoDate(addDays(startDate, -1));
  const priorStart = isoDate(addDays(startDate, -days));
  return { start, end, priorStart, priorEnd };
}

function summarisePeriod(
  transactions: Transaction[],
  currency: Currency,
  label: string,
  bounds: ReturnType<typeof periodBounds>,
  rates?: Record<string, number>
): CheckinPeriodSummary {
  const current = computeSummaryWithFx(
    filterTransactionsByPeriod(transactions, bounds.start, bounds.end),
    currency,
    rates,
    currency
  );
  const prior = computeSummaryWithFx(
    filterTransactionsByPeriod(transactions, bounds.priorStart, bounds.priorEnd),
    currency,
    rates,
    currency
  );

  return {
    label,
    start: bounds.start,
    end: bounds.end,
    income: current.totalIncome,
    spend: current.totalOutflows,
    surplus: current.surplus,
    priorIncome: prior.totalIncome,
    priorSpend: prior.totalOutflows,
    priorSurplus: prior.surplus,
  };
}

export function buildCheckinPayload(input: {
  transactions: Transaction[];
  accounts: Account[];
  currency: Currency;
  rates?: Record<string, number>;
  now?: Date;
}): CheckinPayload {
  const now = input.now ?? new Date();
  const weekly = summarisePeriod(
    input.transactions,
    input.currency,
    "This week",
    periodBounds(now, 7),
    input.rates
  );
  const monthly = summarisePeriod(
    input.transactions,
    input.currency,
    "This month",
    periodBounds(now, 30),
    input.rates
  );

  const subscriptions = detectSubscriptions(input.transactions);
  const subscriptionsMonthly = totalMonthlySubscriptions(subscriptions);
  const cash = sumAccountCash(input.accounts, input.currency, input.rates, input.currency);
  const lookbackStart = isoDate(addDays(now, -89));
  const lookback = filterTransactionsByPeriod(input.transactions, lookbackStart, isoDate(now));
  const lookbackSummary = computeSummaryWithFx(lookback, input.currency, input.rates, input.currency);
  const monthlySpend = averageMonthlySpend(lookbackSummary.totalOutflows, 90);
  const runway = computeRunway({ cashBalance: cash.total, monthlySpend });

  return {
    currency: input.currency,
    weekly,
    monthly,
    subscriptionsMonthly,
    subscriptionsAnnualised: subscriptionsMonthly * 12,
    cash: cash.total,
    runwayMonths: runway.months,
    ukKeyDates: getUpcomingUkKeyDates(now),
    hasTransactions: input.transactions.length > 0,
    hasCashBalances: cash.accountsWithBalance > 0,
  };
}
