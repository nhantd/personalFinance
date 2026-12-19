"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EditorialCard } from "@/components/ui/editorial-card";
import { ButtonLink } from "@/components/ui/button-link";
import { formatCurrencyPlain } from "@/lib/finance/aggregates";
import { projectCashFlow } from "@/lib/finance/forecast";
import { detectRecurringSeries } from "@/lib/finance/recurring";
import { sumAccountCash } from "@/lib/finance/cash";
import { averageDailyVariableSpend } from "@/lib/cfo/metrics";
import type { Account, Currency, Transaction } from "@/lib/types/database";
import { brandClasses } from "@/lib/brand";
import { COLORS } from "@/lib/colors";
import { cn } from "@/lib/utils";

interface ForecastClientProps {
  transactions: Transaction[];
  accounts: Account[];
  currency: Currency;
  fxRates: Record<string, number>;
}

export function ForecastClient({
  transactions,
  accounts,
  currency,
  fxRates,
}: ForecastClientProps) {
  const [extraSave, setExtraSave] = useState(0);
  const [cutSubscriptions, setCutSubscriptions] = useState(0);
  const [threshold, setThreshold] = useState(200);
  const [horizon, setHorizon] = useState(90);

  const cash = sumAccountCash(accounts, currency, fxRates, currency);
  const startingBalance = cash.accountsWithBalance > 0 ? cash.total : 0;

  const series = useMemo(
    () =>
      detectRecurringSeries(
        transactions.map((tx) => ({
          date: tx.date,
          amount: Number(tx.amount),
          description: tx.description,
          merchant_name: tx.merchant_name,
          is_income: tx.is_income,
          category: tx.category,
          currency: tx.currency,
          pending: tx.pending,
          is_internal_transfer: tx.is_internal_transfer,
        }))
      ),
    [transactions]
  );

  const points = useMemo(
    () =>
      projectCashFlow({
        startingBalance,
        recurring: series,
        averageDailyVariableSpend: averageDailyVariableSpend(transactions),
        days: horizon,
        lowBalanceThreshold: threshold,
        scenarios: {
          extraMonthlySave: extraSave,
          cutSubscriptionsMonthly: cutSubscriptions,
        },
      }),
    [startingBalance, series, transactions, horizon, threshold, extraSave, cutSubscriptions]
  );

  const chartData = points.map((point) => ({
    label: point.weekEnd.slice(5),
    balance: point.projectedBalance,
  }));
  const alerts = points.filter((point) => point.lowBalance);
  const empty = transactions.length === 0 && cash.accountsWithBalance === 0;
  const ending = points[points.length - 1]?.projectedBalance ?? startingBalance;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-light tracking-tight">Forecast</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A 30–90 day cash view from recurring items and average variable spend.
          Insights, not advice.
        </p>
      </div>

      {empty ? (
        <div className={cn(brandClasses.mockCard, "py-12 text-center")}>
          <p className="text-lg font-medium">No forecast yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Connect your bank so balances and transactions can feed the cash view.
          </p>
          <div className="mt-6">
            <ButtonLink href="/accounts" className={brandClasses.btnPrimary}>
              Connect your bank
            </ButtonLink>
          </div>
        </div>
      ) : (
        <>
          <EditorialCard title={`${horizon}-day cash`} index="CASH" subtitle="Projected from recurring items and recent spend">
            <p className={`${brandClasses.mockSerifStat} text-foreground`}>
              {formatCurrencyPlain(ending, currency)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Starting from {formatCurrencyPlain(startingBalance, currency)}
              {cash.accountsWithBalance === 0 ? " — connect a bank for live balances." : ""}
            </p>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                    tickFormatter={(v) =>
                      formatCurrencyPlain(Number(v), currency).replace(/\.\d{2}$/, "")
                    }
                    width={72}
                  />
                  <Tooltip
                    formatter={(value) => [formatCurrencyPlain(Number(value), currency), "Balance"]}
                    contentStyle={{
                      background: "var(--card)",
                      border: "1px solid var(--border)",
                      borderRadius: "8px",
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="balance"
                    stroke={COLORS.forest}
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </EditorialCard>

          <EditorialCard title="Scenarios" index="WHAT IF">
            <div className="space-y-5">
              <label className="block space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>Horizon</span>
                  <span className="font-mono">{horizon} days</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={90}
                  step={30}
                  value={horizon}
                  onChange={(e) => setHorizon(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </label>
              <label className="block space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>Low-balance threshold</span>
                  <span className="font-mono">{formatCurrencyPlain(threshold, currency)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2000}
                  step={50}
                  value={threshold}
                  onChange={(e) => setThreshold(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </label>
              <label className="block space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>Extra save / month</span>
                  <span className="font-mono">{formatCurrencyPlain(extraSave, currency)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1000}
                  step={10}
                  value={extraSave}
                  onChange={(e) => setExtraSave(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </label>
              <label className="block space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span>Cut subscriptions / month</span>
                  <span className="font-mono">{formatCurrencyPlain(cutSubscriptions, currency)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={400}
                  step={5}
                  value={cutSubscriptions}
                  onChange={(e) => setCutSubscriptions(Number(e.target.value))}
                  className="w-full accent-[var(--accent)]"
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Insights, not advice. Scenarios adjust projected cash; they are not a guarantee.
              </p>
            </div>
          </EditorialCard>

          <EditorialCard title="Low-balance weeks" index="ALERT">
            {alerts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No weeks fall below {formatCurrencyPlain(threshold, currency)} in this view.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {alerts.map((alert) => (
                  <div
                    key={alert.weekStart}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <p className="text-sm">
                      Week of {alert.weekStart} projected below threshold
                    </p>
                    <p className="font-mono text-sm">
                      {formatCurrencyPlain(alert.projectedBalance, currency)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </EditorialCard>
        </>
      )}
    </div>
  );
}
