"use client";

import { EditorialCard } from "@/components/ui/editorial-card";
import { ButtonLink } from "@/components/ui/button-link";
import { formatCurrencyPlain } from "@/lib/finance/aggregates";
import {
  annualisedAmount,
  annualisedSubscriptionCost,
  detectRecurringSeries,
  monthlyEquivalent,
} from "@/lib/finance/recurring";
import type { Currency, Transaction } from "@/lib/types/database";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

interface SubscriptionsClientProps {
  transactions: Transaction[];
  currency: Currency;
}

export function SubscriptionsClient({ transactions, currency }: SubscriptionsClientProps) {
  const series = detectRecurringSeries(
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
  );
  const subscriptions = series.filter((item) => item.kind === "subscription");
  const bills = series.filter((item) => item.kind === "bill");
  const income = series.filter((item) => item.kind === "income");
  const annualised = annualisedSubscriptionCost(series);
  const monthly = subscriptions.reduce(
    (sum, item) => sum + monthlyEquivalent(item.avgAmount, item.cadence),
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-light tracking-tight">Subscriptions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Recurring bills, subscriptions, and income detected from your transactions.
          Insights, not advice.
        </p>
      </div>

      {transactions.length === 0 ? (
        <div className={cn(brandClasses.mockCard, "py-12 text-center")}>
          <p className="text-lg font-medium">No subscriptions to show yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Connect your bank to detect recurring charges.
          </p>
          <div className="mt-6">
            <ButtonLink href="/accounts" className={brandClasses.btnPrimary}>
              Connect your bank
            </ButtonLink>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <EditorialCard title="Monthly" index="MO" variant="compact">
              <p className="font-mono text-lg">{formatCurrencyPlain(monthly, currency)}</p>
            </EditorialCard>
            <EditorialCard title="Annualised" index="YR" variant="compact">
              <p className="font-mono text-lg">{formatCurrencyPlain(annualised, currency)}</p>
            </EditorialCard>
          </div>

          <SeriesList
            title="Subscriptions"
            items={subscriptions}
            currency={currency}
            empty="No recurring subscriptions stood out in the current history."
          />
          <SeriesList
            title="Bills"
            items={bills}
            currency={currency}
            empty="No recurring bills detected yet."
          />
          <SeriesList
            title="Income"
            items={income}
            currency={currency}
            empty="No recurring income detected yet."
          />
        </>
      )}
    </div>
  );
}

function SeriesList({
  title,
  items,
  currency,
  empty,
}: {
  title: string;
  items: ReturnType<typeof detectRecurringSeries>;
  currency: Currency;
  empty: string;
}) {
  return (
    <EditorialCard title={title} index="LIST" subtitle={`${items.length} series`}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="divide-y divide-border/60">
          {items.map((item) => (
            <div
              key={`${item.kind}-${item.merchantKey}`}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="truncate font-medium">{item.displayName}</p>
                <p className="text-xs text-muted-foreground">
                  {item.cadence} · {item.occurrenceCount} payment
                  {item.occurrenceCount === 1 ? "" : "s"} · last {item.lastSeenDate}
                  {item.nextExpectedDate ? ` · next ${item.nextExpectedDate}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono text-sm">
                  {formatCurrencyPlain(monthlyEquivalent(item.avgAmount, item.cadence), currency)}
                  <span className="text-xs text-muted-foreground"> / mo</span>
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {formatCurrencyPlain(annualisedAmount(item.avgAmount, item.cadence), currency)} / year
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </EditorialCard>
  );
}
