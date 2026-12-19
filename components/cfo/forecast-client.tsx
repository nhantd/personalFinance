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
import { build90DayForecast } from "@/lib/finance/forecast";
import { sumAccountCash } from "@/lib/finance/cash";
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

  const cash = sumAccountCash(accounts, currency, fxRates, currency);
  const startingBalance = cash.accountsWithBalance > 0 ? cash.total : 0;

  const forecast = useMemo(
    () =>
      build90DayForecast({
        startingBalance,
        transactions,
        extraSaveMonthly: extraSave,
        cutSubscriptionsMonthly: cutSubscriptions,
      }),
    [startingBalance, transactions, extraSave, cutSubscriptions],
  );

  const chartData = forecast.points.filter((_, i) => i % 3 === 0 || i === forecast.points.length - 1);
  const empty = transactions.length === 0 && cash.accountsWithBalance === 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-light tracking-tight">Forecast</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A 90-day cash view from recent activity, with simple save and subscription scenarios.
        </p>
      </div>

      {empty ? (
        <div className={cn(brandClasses.mockCard, "py-12 text-center")}>
          <p className="text-lg font-medium">No forecast yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Connect your bank so balances and transactions can feed the 90-day view.
          </p>
          <div className="mt-6">
            <ButtonLink href="/accounts" className={brandClasses.btnPrimary}>
              Connect your bank
            </ButtonLink>
          </div>
        </div>
      ) : (
        <>
          <EditorialCard title="90-day cash" index="90D" subtitle="Projected from recent net cash flow">
            <p className={`${brandClasses.mockSerifStat} text-foreground`}>
              {formatCurrencyPlain(forecast.points[forecast.points.length - 1]?.balance ?? startingBalance, currency)}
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
                  <span>Extra save £ / month</span>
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
                  <span>Cut subscriptions £ / month</span>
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
                Insights, not advice. Scenarios adjust the daily run-rate; they are not a guarantee.
              </p>
            </div>
          </EditorialCard>

          <EditorialCard title="Low-balance alerts" index="ALERT">
            {forecast.lowBalanceAlerts.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No low-balance days in this 90-day view at the current run-rate.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {forecast.lowBalanceAlerts.map((alert) => (
                  <div key={alert.date} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <p className="text-sm">{alert.message}</p>
                    <p className="font-mono text-sm">
                      {formatCurrencyPlain(alert.balance, currency)}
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
