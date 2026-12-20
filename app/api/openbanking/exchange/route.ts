import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOpenBankingProvider } from "@/lib/openbanking";
import { encryptAccessToken } from "@/lib/openbanking/crypto";
import {
  plaidErrorResponse,
  readJsonBody,
  requireOpenBankingReady,
  requireUser,
} from "@/lib/openbanking/http";
import { getPlaidItemMetadata } from "@/lib/openbanking/plaid";
import { revalidateOpenBankingPaths } from "@/lib/openbanking/revalidate";
import { syncBankConnection } from "@/lib/openbanking/sync";

export const maxDuration = 60;

const institutionSchema = z
  .object({
    id: z.string().optional(),
    name: z.string().optional(),
    institution_id: z.string().optional(),
  })
  .optional();

const bodySchema = z.object({
  publicToken: z.string().min(1).optional(),
  public_token: z.string().min(1).optional(),
  institution: institutionSchema,
  metadata: z
    .object({
      institution: institutionSchema,
    })
    .passthrough()
    .optional(),
});

export async function POST(request: Request) {
  const unavailable = requireOpenBankingReady();
  if (unavailable) return unavailable;

  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const parsed = bodySchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const publicToken = parsed.data.publicToken ?? parsed.data.public_token;
  if (!publicToken) {
    return NextResponse.json({ error: "publicToken is required" }, { status: 400 });
  }

  const institutionHint =
    parsed.data.institution ?? parsed.data.metadata?.institution ?? undefined;

  const admin = createAdminClient();
  let connectionId: string | null = null;

  try {
    const provider = getOpenBankingProvider();
    const exchanged = await provider.exchangePublicToken(publicToken);
    const encrypted = encryptAccessToken(exchanged.accessToken);

    let consentExpiresAt: string | null = null;
    try {
      const metadata = await getPlaidItemMetadata(exchanged.accessToken);
      consentExpiresAt = metadata.consentExpiresAt;
    } catch {
      consentExpiresAt = null;
    }

    const institutionId =
      exchanged.institution?.id ??
      institutionHint?.id ??
      institutionHint?.institution_id ??
      null;
    const institutionName =
      exchanged.institution?.name ?? institutionHint?.name ?? null;

    const { data: existing } = await admin
      .from("bank_connections")
      .select("id")
      .eq("user_id", auth.user.id)
      .eq("provider", "plaid")
      .eq("provider_connection_id", exchanged.providerConnectionId)
      .maybeSingle();

    if (existing) {
      connectionId = existing.id;
      const { error: updateError } = await admin
        .from("bank_connections")
        .update({
          institution_id: institutionId,
          institution_name: institutionName,
          status: "active",
          consent_expires_at: consentExpiresAt,
          error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
      if (updateError) throw new Error(updateError.message);
    } else {
      const { data: created, error: insertError } = await admin
        .from("bank_connections")
        .insert({
          user_id: auth.user.id,
          provider: "plaid",
          provider_connection_id: exchanged.providerConnectionId,
          institution_id: institutionId,
          institution_name: institutionName,
          status: "pending",
          consent_expires_at: consentExpiresAt,
        })
        .select("id")
        .single();

      if (insertError || !created) {
        throw new Error(insertError?.message ?? "Could not create connection");
      }
      connectionId = created.id;
    }

    if (!connectionId) {
      throw new Error("Could not persist bank connection");
    }

    const { error: secretError } = await admin
      .from("bank_connection_secrets")
      .upsert({
        connection_id: connectionId,
        encrypted_access_token: encrypted,
        updated_at: new Date().toISOString(),
      });

    if (secretError) throw new Error(secretError.message);

    const syncResult = await syncBankConnection(connectionId, {
      userId: auth.user.id,
    });

    const { data: accounts } = await admin
      .from("accounts")
      .select(
        "id, name, mask, currency, current_balance, available_balance, account_type, institution"
      )
      .eq("connection_id", connectionId)
      .eq("user_id", auth.user.id);

    revalidateOpenBankingPaths();

    return NextResponse.json({
      connection: {
        id: connectionId,
        provider: "plaid",
        providerConnectionId: exchanged.providerConnectionId,
        institutionId,
        institutionName,
        status: syncResult.status,
        consentExpiresAt,
        lastSyncedAt:
          syncResult.status === "active" || syncResult.status === "expired"
            ? new Date().toISOString()
            : null,
        error: syncResult.error ?? null,
        accounts: accounts ?? [],
      },
      sync: syncResult,
    });
  } catch (error) {
    console.error("Open Banking exchange error:", error);
    if (connectionId) {
      await admin
        .from("bank_connections")
        .update({
          status: "error",
          error: error instanceof Error ? error.message : "Exchange failed",
          updated_at: new Date().toISOString(),
        })
        .eq("id", connectionId);
    }
    return plaidErrorResponse(error);
  }
}
