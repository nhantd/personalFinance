"use client";

import Link from "next/link";
import { EditorialCard } from "@/components/ui/editorial-card";
import { ButtonLink } from "@/components/ui/button-link";
import { formatCurrencyPlain } from "@/lib/finance/aggregates";
import { sumAccountCash } from "@/lib/finance/cash";
import { emergencyFundRunway } from "@/lib/finance/runway";
import { monthlyEssentialSpend } from "@/lib/cfo/metrics";
import type { Account, Currency, Transaction } from "@/lib/types/database";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

interface GoalsClientProps {
  transactions: Transaction[];
  accounts: Account[];
  currency: Currency;
  fxRates: Record<string, number>;
}

export function GoalsClient({
  transactions,
  accounts,
  currency,
  fxRates,
}: GoalsClientProps) {
  const cash = sumAccountCash(accounts, currency, fxRates, currency);
  const monthlySpend = monthlyEssentialSpend(transactions);
  const months = emergencyFundRunway(cash.total, monthlySpend);
  const runwayLabel = !Number.isFinite(months)
    ? "—"
    : `${months.toFixed(1)} months`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-light tracking-tight">Goals</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Emergency-fund runway from cash balances and recent spending. Insights, not advice.
        </p>
      </div>

      {transactions.length === 0 && cash.accountsWithBalance === 0 ? (
        <div className={cn(brandClasses.mockCard, "py-12 text-center")}>
          <p className="text-lg font-medium">No runway yet</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Connect your bank to estimate how long cash would last at recent spending.
          </p>
          <div className="mt-6">
            <ButtonLink href="/accounts" className={brandClasses.btnPrimary}>
              Connect your bank
            </ButtonLink>
          </div>
        </div>
      ) : (
        <>
          <EditorialCard title="Runway" index="NOW">
            <p className={`${brandClasses.mockSerifStat} text-foreground`}>{runwayLabel}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Cash {formatCurrencyPlain(cash.total, currency)} against about{" "}
              {formatCurrencyPlain(monthlySpend, currency)} of monthly spending.
            </p>
          </EditorialCard>

          <EditorialCard title="Scenario" index="NOTE">
            <p className="text-sm text-muted-foreground">
              If you save more or trim subscriptions, runway lengthens. Try the sliders
              on{" "}
              <Link href="/forecast" className="text-accent hover:underline">
                Forecast
              </Link>{" "}
              to see a cash path. Insights, not advice.
            </p>
          </EditorialCard>
        </>
      )}
    </div>
  );
}
