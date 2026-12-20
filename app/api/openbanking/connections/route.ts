import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOpenBankingProvider } from "@/lib/openbanking";
import { decryptAccessToken } from "@/lib/openbanking/crypto";
import {
  plaidErrorResponse,
  requirePlaidConfigured,
  requireUser,
} from "@/lib/openbanking/http";
import { revalidateOpenBankingPaths } from "@/lib/openbanking/revalidate";

export const maxDuration = 30;

export async function GET() {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const { data: connections, error } = await auth.supabase
    .from("bank_connections")
    .select(
      "id, provider, provider_connection_id, institution_id, institution_name, status, consent_expires_at, last_synced_at, error, created_at, updated_at"
    )
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const ids = (connections ?? []).map((connection) => connection.id);
  const { data: accounts } = ids.length
    ? await auth.supabase
        .from("accounts")
        .select(
          "id, connection_id, name, mask, currency, current_balance, available_balance, account_type, institution, provider_account_id"
        )
        .eq("user_id", auth.user.id)
        .in("connection_id", ids)
    : { data: [] };

  const accountsByConnection = new Map<string, typeof accounts>();
  for (const account of accounts ?? []) {
    if (!account.connection_id) continue;
    const list = accountsByConnection.get(account.connection_id) ?? [];
    list.push(account);
    accountsByConnection.set(account.connection_id, list);
  }

  return NextResponse.json({
    connections: (connections ?? []).map((connection) => ({
      ...connection,
      accounts: accountsByConnection.get(connection.id) ?? [],
    })),
  });
}

export async function DELETE(request: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const { searchParams } = new URL(request.url);
  const connectionId = searchParams.get("id");
  if (!connectionId) {
    return NextResponse.json({ error: "Missing connection id" }, { status: 400 });
  }

  const { data: connection, error } = await auth.supabase
    .from("bank_connections")
    .select("id, user_id, status")
    .eq("id", connectionId)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!connection) {
    return NextResponse.json({ error: "Connection not found" }, { status: 404 });
  }

  const admin = createAdminClient();

  try {
    const unavailable = requirePlaidConfigured();
    if (!unavailable) {
      const { data: secret } = await admin
        .from("bank_connection_secrets")
        .select("encrypted_access_token")
        .eq("connection_id", connectionId)
        .maybeSingle();

      if (secret?.encrypted_access_token) {
        try {
          const accessToken = decryptAccessToken(secret.encrypted_access_token);
          await getOpenBankingProvider().revokeConnection(accessToken);
        } catch (revokeError) {
          console.error("Plaid item revoke failed:", revokeError);
        }
      }
    }

    const { error: accountDeleteError } = await admin
      .from("accounts")
      .delete()
      .eq("connection_id", connectionId)
      .eq("user_id", auth.user.id);

    if (accountDeleteError) {
      return NextResponse.json(
        { error: accountDeleteError.message },
        { status: 500 }
      );
    }

    await admin
      .from("bank_connection_secrets")
      .delete()
      .eq("connection_id", connectionId);

    const { error: deleteError } = await admin
      .from("bank_connections")
      .delete()
      .eq("id", connectionId)
      .eq("user_id", auth.user.id);

    if (deleteError) {
      return NextResponse.json({ error: deleteError.message }, { status: 500 });
    }

    revalidateOpenBankingPaths();
    return NextResponse.json({ success: true });
  } catch (deleteFailure) {
    console.error("Open Banking disconnect error:", deleteFailure);
    return plaidErrorResponse(deleteFailure);
  }
}
