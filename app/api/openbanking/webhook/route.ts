import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPlaidConfigured } from "@/lib/openbanking/config";
import { syncBankConnection } from "@/lib/openbanking/sync";
import { verifyOpenBankingWebhook } from "@/lib/openbanking/webhook";

export const maxDuration = 60;

interface PlaidWebhookBody {
  webhook_type?: string;
  webhook_code?: string;
  item_id?: string;
  error?: {
    error_code?: string;
    error_message?: string;
  } | null;
  consent_expiration_time?: string | null;
}

async function findConnectionId(itemId: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("bank_connections")
    .select("id")
    .eq("provider", "plaid")
    .eq("provider_connection_id", itemId)
    .maybeSingle();
  return data?.id ?? null;
}

async function markConnection(
  connectionId: string,
  updates: Record<string, unknown>
) {
  const admin = createAdminClient();
  await admin
    .from("bank_connections")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", connectionId);
}

export async function POST(request: Request) {
  const rawBody = await request.text();

  if (!isPlaidConfigured()) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const verified = await verifyOpenBankingWebhook(request, rawBody);
  if (!verified) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let body: PlaidWebhookBody = {};
  try {
    body = JSON.parse(rawBody) as PlaidWebhookBody;
  } catch {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const itemId = body.item_id;
  if (!itemId) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const connectionId = await findConnectionId(itemId);
  if (!connectionId) {
    return NextResponse.json({ received: true }, { status: 200 });
  }

  const code = body.webhook_code ?? "";
  const type = body.webhook_type ?? "";

  try {
    if (
      code === "SYNC_UPDATES_AVAILABLE" ||
      code === "DEFAULT_UPDATE" ||
      code === "INITIAL_UPDATE" ||
      code === "HISTORICAL_UPDATE" ||
      code === "TRANSACTIONS_REMOVED"
    ) {
      await syncBankConnection(connectionId);
    } else if (code === "PENDING_EXPIRATION" || code === "PENDING_DISCONNECT") {
      await markConnection(connectionId, {
        status: "expired",
        consent_expires_at: body.consent_expiration_time ?? undefined,
        error: code,
      });
    } else if (
      type === "ITEM" &&
      (code === "ERROR" || code === "USER_PERMISSION_REVOKED")
    ) {
      const errorCode = body.error?.error_code ?? code;
      await markConnection(connectionId, {
        status:
          errorCode === "USER_PERMISSION_REVOKED" ? "revoked" : "error",
        error: body.error?.error_message
          ? `${errorCode}: ${body.error.error_message}`
          : errorCode,
      });
    } else if (code === "LOGIN_REPAIRED" || code === "NEW_ACCOUNTS_AVAILABLE") {
      await syncBankConnection(connectionId);
    }
  } catch (error) {
    console.error("Open Banking webhook handling error:", error);
  }

  return NextResponse.json({ received: true }, { status: 200 });
}
