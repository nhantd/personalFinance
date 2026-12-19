import {
  monthlyEquivalent,
  type RecurringSeriesCandidate,
} from "@/lib/finance/recurring";
import type { RecurringCadence, RecurringKind } from "@/lib/types/database";

export interface ForecastRecurringItem {
  cadence: RecurringCadence;
  avgAmount?: number;
  avg_amount?: number;
  kind: RecurringKind;
  nextExpectedDate?: string | null;
  next_expected_date?: string | null;
  status?: "active" | "paused";
}

export interface CashFlowScenario {
  extraMonthlySave?: number;
  cutSubscriptionsMonthly?: number;
}

export interface ProjectCashFlowInput {
  startingBalance: number;
  recurring: Array<ForecastRecurringItem | RecurringSeriesCandidate>;
  averageDailyVariableSpend: number;
  days: number;
  lowBalanceThreshold: number;
  scenarios?: CashFlowScenario;
  startDate?: string;
}

export interface CashFlowWeekPoint {
  weekStart: string;
  weekEnd: string;
  projectedBalance: number;
  lowBalance: boolean;
  income: number;
  outflows: number;
}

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

function cadenceDays(cadence: RecurringCadence): number {
  if (cadence === "weekly") return 7;
  if (cadence === "annual") return 365;
  return 30;
}

function itemAmount(item: ForecastRecurringItem | RecurringSeriesCandidate): number {
  const rec = item as ForecastRecurringItem & RecurringSeriesCandidate;
  return Math.abs(Number(rec.avgAmount ?? rec.avg_amount ?? 0));
}

function itemNextDate(
  item: ForecastRecurringItem | RecurringSeriesCandidate,
  fallback: string
): string {
  const rec = item as ForecastRecurringItem & RecurringSeriesCandidate;
  return rec.nextExpectedDate ?? rec.next_expected_date ?? fallback;
}

function signedDailyScenario(scenarios?: CashFlowScenario): number {
  if (!scenarios) return 0;
  const extraSave = (scenarios.extraMonthlySave ?? 0) / 30;
  const cutSubs = (scenarios.cutSubscriptionsMonthly ?? 0) / 30;
  // Extra save reduces cash; cutting subscriptions increases cash.
  return cutSubs - extraSave;
}

/**
 * Project cash over `days`, returning one point per week.
 * Recurring income is added; bills/subscriptions are subtracted.
 * Variable spend is applied daily. Scenario adjustments are spread daily.
 */
export function projectCashFlow(input: ProjectCashFlowInput): CashFlowWeekPoint[] {
  const startDate = (input.startDate ?? new Date().toISOString()).slice(0, 10);
  const days = Math.max(0, Math.floor(input.days));
  if (days === 0) return [];

  const activeRecurring = input.recurring.filter((item) => {
    const status = (item as ForecastRecurringItem).status;
    return status !== "paused";
  });

  const remainingCuts = {
    monthly: input.scenarios?.cutSubscriptionsMonthly ?? 0,
  };

  type Scheduled = {
    date: string;
    amount: number;
    kind: RecurringKind;
  };

  const events: Scheduled[] = [];
  const horizonEnd = addUtcDays(startDate, days - 1);

  for (const item of activeRecurring) {
    const amount = itemAmount(item);
    let next = itemNextDate(item, startDate);
    const step = cadenceDays(item.cadence);

    // If next expected is before the window, roll forward.
    while (next < startDate) {
      next = addUtcDays(next, step);
    }

    while (next <= horizonEnd) {
      let signed = item.kind === "income" ? amount : -amount;
      if (item.kind === "subscription" && remainingCuts.monthly > 0) {
        const monthly = monthlyEquivalent(amount, item.cadence);
        const cutShare =
          monthly > 0 ? Math.min(amount, (remainingCuts.monthly / 30) * step) : 0;
        signed += cutShare;
      }
      events.push({ date: next, amount: signed, kind: item.kind });
      next = addUtcDays(next, step);
    }
  }

  const eventsByDate = new Map<string, Scheduled[]>();
  for (const event of events) {
    const list = eventsByDate.get(event.date) ?? [];
    list.push(event);
    eventsByDate.set(event.date, list);
  }

  const dailyScenario = signedDailyScenario({
    extraMonthlySave: input.scenarios?.extraMonthlySave,
    // Subscription cuts already applied on events when possible; leftover handled daily
    cutSubscriptionsMonthly: 0,
  });

  let balance = input.startingBalance;
  const points: CashFlowWeekPoint[] = [];

  let weekStart = startDate;
  let weekIncome = 0;
  let weekOutflows = 0;
  let weekLow = false;
  let daysIntoWeek = 0;

  for (let i = 0; i < days; i++) {
    const date = addUtcDays(startDate, i);
    const dayEvents = eventsByDate.get(date) ?? [];

    for (const event of dayEvents) {
      balance += event.amount;
      if (event.amount >= 0) weekIncome += event.amount;
      else weekOutflows += Math.abs(event.amount);
    }

    balance -= input.averageDailyVariableSpend;
    weekOutflows += input.averageDailyVariableSpend;
    balance += dailyScenario;
    if (dailyScenario < 0) weekOutflows += Math.abs(dailyScenario);
    else weekIncome += dailyScenario;

    if (balance < input.lowBalanceThreshold) weekLow = true;

    daysIntoWeek += 1;
    const isLastDay = i === days - 1;
    if (daysIntoWeek === 7 || isLastDay) {
      points.push({
        weekStart,
        weekEnd: date,
        projectedBalance: Math.round(balance * 100) / 100,
        lowBalance: weekLow,
        income: Math.round(weekIncome * 100) / 100,
        outflows: Math.round(weekOutflows * 100) / 100,
      });
      weekStart = addUtcDays(date, 1);
      weekIncome = 0;
      weekOutflows = 0;
      weekLow = false;
      daysIntoWeek = 0;
    }
  }

  return points;
}
