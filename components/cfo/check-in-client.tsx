"use client";

import Link from "next/link";
import { EditorialCard } from "@/components/ui/editorial-card";
import { ButtonLink } from "@/components/ui/button-link";
import { formatCurrencyPlain } from "@/lib/finance/aggregates";
import type { CheckinPayload } from "@/lib/cfo/checkin";
import { annualisedSubscriptionCost, monthlyEquivalent } from "@/lib/finance/recurring";
import type { Currency } from "@/lib/types/database";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

export interface CheckInViewModel {
  weekly: CheckinPayload;
  monthly: CheckinPayload;
  hasTransactions: boolean;
  hasCashBalances: boolean;
}

function deltaLabel(current: number, prior: number, currency: Currency): string {
  const delta = current - prior;
  if (prior === 0 && current === 0) return "No change vs prior period";
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return `${sign}${formatCurrencyPlain(Math.abs(delta), currency)} vs prior`;
}

function PeriodCards({
  period,
}: {
  period: CheckinPayload;
}) {
  const currency = period.currency as Currency;
  const cards = [
    { key: "income", label: "Income", value: period.income, prior: period.priorIncome },
    { key: "spend", label: "Spend", value: period.spend, prior: period.priorSpend },
    { key: "surplus", label: "Surplus", value: period.surplus, prior: period.priorSurplus },
  ] as const;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {cards.map((card, i) => (
        <EditorialCard key={card.key} title={card.label} index={`0${i + 1}`} variant="compact">
          <p className="font-mono text-lg">{formatCurrencyPlain(card.value, currency)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {deltaLabel(card.value, card.prior, currency)}
          </p>
        </EditorialCard>
      ))}
    </div>
  );
}

export function CheckInClient({ payload }: { payload: CheckInViewModel }) {
  const currency = payload.monthly.currency as Currency;
  const annualised = annualisedSubscriptionCost(
    payload.monthly.subscriptions.map((item) => ({
      kind: "subscription" as const,
      avgAmount: item.amount,
      cadence: item.cadence as "weekly" | "monthly" | "annual",
    }))
  );
  const monthlySubs = payload.monthly.subscriptions.reduce(
    (sum, item) =>
      sum + monthlyEquivalent(item.amount, item.cadence as "weekly" | "monthly" | "annual"),
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-light tracking-tight">Check-in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Weekly and monthly picture of income, spend, surplus, runway, and upcoming UK dates.
          Insights, not advice.
        </p>
      </div>

      {!payload.hasTransactions && (
        <div className={cn(brandClasses.mockCard, "py-12 text-center")}>
          <p className="text-lg font-medium">Nothing to check in yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Connect your bank to see this week and month at a glance.
          </p>
          <div className="mt-6">
            <ButtonLink href="/accounts" className={brandClasses.btnPrimary}>
              Connect your bank
            </ButtonLink>
          </div>
        </div>
      )}

      <p className="text-sm text-muted-foreground">{payload.monthly.headline}</p>

      <EditorialCard
        title="This week"
        index="7D"
        subtitle={`${payload.weekly.periodStart ?? ""} – ${payload.weekly.periodEnd ?? ""}`}
      >
        <PeriodCards period={payload.weekly} />
      </EditorialCard>

      <EditorialCard
        title="This month"
        index="30D"
        subtitle={`${payload.monthly.periodStart ?? ""} – ${payload.monthly.periodEnd ?? ""}`}
      >
        <PeriodCards period={payload.monthly} />
      </EditorialCard>

      {payload.monthly.topChanges.length > 0 && (
        <EditorialCard title="Top changes" index="Δ">
          <div className="divide-y divide-border/60">
            {payload.monthly.topChanges.map((change) => (
              <div
                key={change.category}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <p className="capitalize">{change.category}</p>
                <p className="font-mono text-sm">
                  {formatCurrencyPlain(change.current, currency)}
                  <span className="ml-2 text-xs text-muted-foreground">
                    {change.delta >= 0 ? "+" : "−"}
                    {formatCurrencyPlain(Math.abs(change.delta), currency)} vs prior
                  </span>
                </p>
              </div>
            ))}
          </div>
        </EditorialCard>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <EditorialCard title="Subscriptions" index="SUB" variant="compact">
          <p className="font-mono text-lg">
            {formatCurrencyPlain(annualised, currency)}
            <span className="ml-1 text-xs text-muted-foreground">/ year</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            About {formatCurrencyPlain(monthlySubs, currency)} a month.{" "}
            <Link href="/subscriptions" className="text-accent hover:underline">
              Review subscriptions
            </Link>
          </p>
        </EditorialCard>

        <EditorialCard title="Runway" index="RUN" variant="compact">
          <p className="font-mono text-lg">
            {payload.hasCashBalances
              ? payload.monthly.runwayMonths == null
                ? "—"
                : `${payload.monthly.runwayMonths.toFixed(1)} months`
              : "Add balances"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {payload.hasCashBalances
              ? `Cash ${formatCurrencyPlain(payload.monthly.cashBalance, currency)} at recent spending.`
              : "Connect a bank so cash balances can feed runway."}{" "}
            <Link href="/goals" className="text-accent hover:underline">
              Goals
            </Link>
          </p>
        </EditorialCard>
      </div>

      <EditorialCard title="UK key dates" index="UK">
        <div className="divide-y divide-border/60">
          {payload.monthly.upcomingUkDates.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <p className="font-medium">{item.label}</p>
              <p className="font-mono text-sm text-muted-foreground">{item.date}</p>
            </div>
          ))}
        </div>
      </EditorialCard>
    </div>
  );
}
