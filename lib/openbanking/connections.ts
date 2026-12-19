import type { SupabaseClient } from "@supabase/supabase-js";
import type { BankConnection } from "@/lib/types/database";

export async function loadBankConnections(
  supabase: SupabaseClient,
  userId: string
): Promise<BankConnection[]> {
  const { data, error } = await supabase
    .from("bank_connections")
    .select(
      "id, user_id, provider, provider_connection_id, institution_id, institution_name, status, consent_expires_at, last_synced_at, sync_cursor, error, created_at, updated_at"
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) return [];
  return (data ?? []) as BankConnection[];
}

export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / 86_400_000);
}

export function consentNeedsAttention(
  expiresAt: string | null,
  status?: string | null
): boolean {
  if (status === "expired" || status === "error") return true;
  const days = daysUntil(expiresAt);
  return days != null && days <= 14;
}
