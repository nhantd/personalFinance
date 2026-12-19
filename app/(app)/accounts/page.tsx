import { createClient } from "@/lib/supabase/server";
import { AccountsPageClient } from "@/components/accounts/accounts-page-client";
import { getBaseCurrency, getUserProfile } from "@/lib/finance/profile";
import { loadBankConnections } from "@/lib/openbanking/connections";
import type { Account } from "@/lib/types/database";

export default async function AccountsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const profile = await getUserProfile(supabase, user!.id);
  const baseCurrency = getBaseCurrency(profile);

  const [{ data: accounts }, connections] = await Promise.all([
    supabase
      .from("accounts")
      .select("*")
      .eq("user_id", user!.id)
      .order("created_at", { ascending: true }),
    loadBankConnections(supabase, user!.id),
  ]);

  return (
    <AccountsPageClient
      accounts={(accounts ?? []) as Account[]}
      connections={connections}
      defaultCurrency={baseCurrency}
    />
  );
}
