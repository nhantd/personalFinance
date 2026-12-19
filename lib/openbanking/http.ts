import { NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import {
  isOpenBankingEncryptionConfigured,
  isPlaidConfigured,
} from "@/lib/openbanking/config";
import { getPlaidErrorPayload } from "@/lib/openbanking/plaid";

export function openBankingUnavailable() {
  return NextResponse.json(
    { error: "Open Banking is not configured" },
    { status: 503 }
  );
}

export function requirePlaidConfigured() {
  if (!isPlaidConfigured()) {
    return openBankingUnavailable();
  }
  return null;
}

export function requireOpenBankingReady() {
  if (!isPlaidConfigured() || !isOpenBankingEncryptionConfigured()) {
    return openBankingUnavailable();
  }
  return null;
}

export async function requireUser(): Promise<
  | { user: User; supabase: Awaited<ReturnType<typeof createClient>> }
  | { response: NextResponse }
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { user, supabase };
}

export function plaidErrorResponse(error: unknown, fallbackStatus = 500) {
  const { errorCode, errorMessage } = getPlaidErrorPayload(error);
  const status =
    errorCode === "ITEM_LOGIN_REQUIRED" || errorCode === "PENDING_EXPIRATION"
      ? 409
      : fallbackStatus;

  return NextResponse.json(
    { error: errorMessage, code: errorCode },
    { status }
  );
}

export async function readJsonBody<T>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}
