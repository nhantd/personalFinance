import type { SupabaseClient } from "@supabase/supabase-js";
import type { BankConnection } from "@/lib/types/database";

const CONNECTION_TABLES = [
  "openbanking_connections",
  "bank_connections",
  "plaid_items",
] as const;

function asString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function normalizeConnection(row: Record<string, unknown>): BankConnection | null {
  const id = asString(row.id);
  const userId = asString(row.user_id);
  if (!id || !userId) return null;

  return {
    id,
    user_id: userId,
    institution_name:
      asString(row.institution_name) ??
      asString(row.institution) ??
      asString(row.name),
    status: asString(row.status) ?? "active",
    last_synced_at:
      asString(row.last_synced_at) ??
      asString(row.last_sync_at) ??
      asString(row.updated_at),
    consent_expires_at:
      asString(row.consent_expires_at) ??
      asString(row.consent_expiration_time) ??
      asString(row.expires_at),
    created_at: asString(row.created_at) ?? new Date().toISOString(),
  };
}

export async function loadBankConnections(
  supabase: SupabaseClient,
  userId: string
): Promise<BankConnection[]> {
  for (const table of CONNECTION_TABLES) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (error) continue;
    return (data ?? [])
      .map((row) => normalizeConnection(row as Record<string, unknown>))
      .filter((row): row is BankConnection => row != null);
  }

  return [];
}

export function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return null;
  return Math.ceil((target - Date.now()) / 86_400_000);
}

export function consentNeedsAttention(expiresAt: string | null): boolean {
  const days = daysUntil(expiresAt);
  return days != null && days <= 14;
}
