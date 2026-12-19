import { createClient } from "@/lib/supabase/server";
import { SubscriptionsClient } from "@/components/cfo/subscriptions-client";
import { getBaseCurrency, getUserProfile } from "@/lib/finance/profile";
import type { Transaction } from "@/lib/types/database";

export default async function SubscriptionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profile = await getUserProfile(supabase, user!.id);
  const baseCurrency = getBaseCurrency(profile);

  const { data: transactions } = await supabase
    .from("transactions")
    .select("*")
    .eq("user_id", user!.id)
    .order("date", { ascending: false });

  return (
    <SubscriptionsClient
      transactions={(transactions ?? []) as Transaction[]}
      currency={baseCurrency}
    />
  );
}
