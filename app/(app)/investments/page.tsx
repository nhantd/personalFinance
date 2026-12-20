import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { InvestmentsPageSkeleton } from "@/components/skeletons/page-skeletons";
import { InvestmentsClient } from "@/components/investments/investments-client";
import { createFxContext } from "@/lib/finance/fx-context";
import { getBaseCurrency, getUserProfile } from "@/lib/finance/profile";
import { isInvestmentAccount } from "@/lib/finance/account-classification";
import { collectAssetCurrencies, computeAssetEquity } from "@/lib/finance/net-worth";
import { toBaseCurrency } from "@/lib/finance/fx-context";
import type { Account, Asset } from "@/lib/types/database";

export default async function InvestmentsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profile = await getUserProfile(supabase, user!.id);
  const baseCurrency = getBaseCurrency(profile);

  const [{ data: assets }, { data: accounts }] = await Promise.all([
    supabase
      .from("assets")
      .select("*")
      .eq("user_id", user!.id)
      .eq("kind", "investment")
      .order("updated_at", { ascending: false }),
    supabase
      .from("accounts")
      .select("*")
      .eq("user_id", user!.id)
      .order("created_at", { ascending: true }),
  ]);

  const list = (assets ?? []) as Asset[];
  const linkedInvestments = ((accounts ?? []) as Account[]).filter(isInvestmentAccount);

  const fx = await createFxContext(baseCurrency, [
    ...collectAssetCurrencies(list),
    ...linkedInvestments.map((account) => account.currency),
  ]);

  const convertedTotals: Record<string, number> = {};
  let totalInvestments = 0;

  for (const asset of list) {
    const equity = computeAssetEquity(asset, fx);
    convertedTotals[asset.id] = equity;
    totalInvestments += equity;
  }

  const linkedTotals: Record<string, number> = {};
  for (const account of linkedInvestments) {
    const amount =
      account.current_balance == null || Number.isNaN(Number(account.current_balance))
        ? 0
        : Number(account.current_balance);
    const converted = toBaseCurrency(amount, account.currency, fx);
    linkedTotals[account.id] = converted;
    totalInvestments += converted;
  }

  return (
    <Suspense fallback={<InvestmentsPageSkeleton />}>
      <InvestmentsClient
        assets={list}
        linkedAccounts={linkedInvestments}
        defaultCurrency={baseCurrency}
        convertedTotals={convertedTotals}
        linkedTotals={linkedTotals}
        totalInvestments={totalInvestments}
      />
    </Suspense>
  );
}
