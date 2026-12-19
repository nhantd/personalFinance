"use client";

import { EditorialCard } from "@/components/ui/editorial-card";
import { ButtonLink } from "@/components/ui/button-link";
import { formatCurrencyPlain } from "@/lib/finance/aggregates";
import { detectSubscriptions, totalMonthlySubscriptions } from "@/lib/finance/recurring";
import type { Currency, Transaction } from "@/lib/types/database";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

interface SubscriptionsClientProps {
  transactions: Transaction[];
  currency: Currency;
}

export function SubscriptionsClient({ transactions, currency }: SubscriptionsClientProps) {
  const charges = detectSubscriptions(transactions);
  const monthly = totalMonthlySubscriptions(charges);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-light tracking-tight">Subscriptions</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Recurring charges detected from your transactions, shown monthly and annualised.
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
              <p className="font-mono text-lg">{formatCurrencyPlain(monthly * 12, currency)}</p>
            </EditorialCard>
          </div>

          <EditorialCard
            title="Detected recurring"
            index="LIST"
            subtitle={`${charges.length} charge${charges.length === 1 ? "" : "s"}`}
          >
            {charges.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No recurring subscriptions stood out in the current history.
              </p>
            ) : (
              <div className="divide-y divide-border/60">
                {charges.map((charge) => (
                  <div
                    key={charge.key}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{charge.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {charge.cadence} · {charge.occurrences} payment
                        {charge.occurrences === 1 ? "" : "s"} · last {charge.lastDate}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm">
                        {formatCurrencyPlain(charge.monthlyAmount, currency)}
                        <span className="text-xs text-muted-foreground"> / mo</span>
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {formatCurrencyPlain(charge.annualisedAmount, currency)} / year
                      </p>
                    </div>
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
