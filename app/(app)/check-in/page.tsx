import { createClient } from "@/lib/supabase/server";
import { CheckInClient } from "@/components/cfo/check-in-client";
import { buildCheckinPayload } from "@/lib/cfo/checkin";
import { createFxContext } from "@/lib/finance/fx-context";
import { getBaseCurrency, getUserProfile } from "@/lib/finance/profile";
import type { Account, Transaction } from "@/lib/types/database";

export default async function CheckInPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profile = await getUserProfile(supabase, user!.id);
  const baseCurrency = getBaseCurrency(profile);

  const [{ data: transactions }, { data: accounts }] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("user_id", user!.id)
      .order("date", { ascending: false }),
    supabase
      .from("accounts")
      .select("*")
      .eq("user_id", user!.id)
      .order("created_at", { ascending: true }),
  ]);

  const txList = (transactions ?? []) as Transaction[];
  const accountList = (accounts ?? []) as Account[];
  const fx = await createFxContext(baseCurrency, [
    ...txList.map((t) => t.currency),
    ...accountList.map((a) => a.currency),
  ]);

  const payload = buildCheckinPayload({
    transactions: txList,
    accounts: accountList,
    currency: baseCurrency,
    rates: fx.rates,
  });

  return <CheckInClient payload={payload} />;
}
