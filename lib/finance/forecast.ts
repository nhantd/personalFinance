import type { Transaction } from "@/lib/types/database";
import { detectSubscriptions, totalMonthlySubscriptions } from "@/lib/finance/recurring";

export interface ForecastPoint {
  date: string;
  label: string;
  balance: number;
}

export interface LowBalanceAlert {
  date: string;
  balance: number;
  message: string;
}

export interface ForecastResult {
  startingBalance: number;
  dailyNet: number;
  points: ForecastPoint[];
  lowBalanceAlerts: LowBalanceAlert[];
}

export interface ForecastInput {
  startingBalance: number;
  transactions: Transaction[];
  extraSaveMonthly?: number;
  cutSubscriptionsMonthly?: number;
  horizonDays?: number;
  lowBalanceThreshold?: number;
  now?: Date;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function recentWindow(transactions: Transaction[], now: Date, days: number): Transaction[] {
  const end = isoDate(now);
  const start = isoDate(addDays(now, -days));
  return transactions.filter((t) => t.date >= start && t.date <= end);
}

export function build90DayForecast(input: ForecastInput): ForecastResult {
  const now = input.now ?? new Date();
  const horizon = input.horizonDays ?? 90;
  const extraSaveMonthly = input.extraSaveMonthly ?? 0;
  const cutSubscriptionsMonthly = input.cutSubscriptionsMonthly ?? 0;
  const threshold = input.lowBalanceThreshold ?? 250;

  const windowTx = recentWindow(input.transactions, now, 60);

  let net = 0;
  for (const tx of windowTx) {
    const amount = Math.abs(Number(tx.amount));
    net += tx.is_income ? amount : -amount;
  }
  const dailyFromHistory = windowTx.length > 0 ? net / 60 : 0;

  const subscriptionsMonthly = totalMonthlySubscriptions(detectSubscriptions(input.transactions));
  const cutApplied = Math.min(Math.max(0, cutSubscriptionsMonthly), subscriptionsMonthly);
  const scenarioDaily = (extraSaveMonthly + cutApplied) / 30.44;
  const dailyNet = dailyFromHistory + scenarioDaily;

  const points: ForecastPoint[] = [];
  const lowBalanceAlerts: LowBalanceAlert[] = [];
  let balance = input.startingBalance;

  for (let i = 0; i <= horizon; i++) {
    const day = addDays(now, i);
    const date = isoDate(day);
    if (i > 0) balance += dailyNet;
    points.push({
      date,
      label: day.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
      balance: Math.round(balance * 100) / 100,
    });

    if (balance < threshold) {
      if (lowBalanceAlerts.length === 0 || lowBalanceAlerts[lowBalanceAlerts.length - 1].date !== date) {
        lowBalanceAlerts.push({
          date,
          balance,
          message:
            balance < 0
              ? `Projected overdraft on ${date}`
              : `Projected balance below ${threshold} on ${date}`,
        });
      }
    }
  }

  const uniqueAlerts = lowBalanceAlerts.filter(
    (alert, index, arr) => index === 0 || arr[index - 1].date !== alert.date
  );

  return {
    startingBalance: input.startingBalance,
    dailyNet,
    points,
    lowBalanceAlerts: uniqueAlerts.slice(0, 8),
  };
}
