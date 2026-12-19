"use client";

import Link from "next/link";
import { EditorialCard } from "@/components/ui/editorial-card";
import { ButtonLink } from "@/components/ui/button-link";
import { formatCurrencyPlain } from "@/lib/finance/aggregates";
import type { CheckinPayload, CheckinPeriodSummary } from "@/lib/cfo/checkin";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

interface CheckInClientProps {
  payload: CheckinPayload;
}

function deltaLabel(current: number, prior: number, currency: CheckinPayload["currency"]): string {
  const delta = current - prior;
  if (prior === 0 && current === 0) return "No change vs prior period";
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  return `${sign}${formatCurrencyPlain(Math.abs(delta), currency)} vs prior`;
}

function PeriodCards({
  period,
  currency,
}: {
  period: CheckinPeriodSummary;
  currency: CheckinPayload["currency"];
}) {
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

export function CheckInClient({ payload }: CheckInClientProps) {
  const { currency } = payload;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-light tracking-tight">Check-in</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Weekly and monthly picture of income, spend, surplus, runway, and upcoming UK dates.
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

      <EditorialCard title="This week" index="7D" subtitle={`${payload.weekly.start} – ${payload.weekly.end}`}>
        <PeriodCards period={payload.weekly} currency={currency} />
      </EditorialCard>

      <EditorialCard title="This month" index="30D" subtitle={`${payload.monthly.start} – ${payload.monthly.end}`}>
        <PeriodCards period={payload.monthly} currency={currency} />
      </EditorialCard>

      <div className="grid gap-4 sm:grid-cols-2">
        <EditorialCard title="Subscriptions" index="SUB" variant="compact">
          <p className="font-mono text-lg">
            {formatCurrencyPlain(payload.subscriptionsAnnualised, currency)}
            <span className="ml-1 text-xs text-muted-foreground">/ year</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            About {formatCurrencyPlain(payload.subscriptionsMonthly, currency)} a month.{" "}
            <Link href="/subscriptions" className="text-accent hover:underline">
              Review subscriptions
            </Link>
          </p>
        </EditorialCard>

        <EditorialCard title="Runway" index="RUN" variant="compact">
          <p className="font-mono text-lg">
            {payload.hasCashBalances
              ? payload.runwayMonths == null
                ? "—"
                : `${payload.runwayMonths.toFixed(1)} months`
              : "Add balances"}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {payload.hasCashBalances
              ? `Cash ${formatCurrencyPlain(payload.cash, currency)} at recent spending.`
              : "Connect a bank so cash balances can feed runway."}{" "}
            <Link href="/goals" className="text-accent hover:underline">
              Goals
            </Link>
          </p>
        </EditorialCard>
      </div>

      <EditorialCard title="UK key dates" index="UK">
        <div className="divide-y divide-border/60">
          {payload.ukKeyDates.map((item) => (
            <div key={item.date + item.label} className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div>
                <p className="font-medium">{item.label}</p>
                <p className="text-xs text-muted-foreground">{item.detail}</p>
              </div>
              <p className="font-mono text-sm text-muted-foreground">{item.date}</p>
            </div>
          ))}
        </div>
      </EditorialCard>
    </div>
  );
}
