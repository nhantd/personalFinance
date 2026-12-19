import { NextResponse } from "next/server";
import { getCronSecret, isPlaidConfigured } from "@/lib/openbanking/config";
import { isOpenBankingEncryptionConfigured } from "@/lib/openbanking/config";
import { syncActiveConnections } from "@/lib/openbanking/sync";

export const maxDuration = 60;

function isAuthorized(request: Request): boolean {
  const secret = getCronSecret();
  if (!secret) return false;

  const header = request.headers.get("authorization");
  if (header === `Bearer ${secret}`) return true;

  const url = new URL(request.url);
  return url.searchParams.get("secret") === secret;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isPlaidConfigured() || !isOpenBankingEncryptionConfigured()) {
    return NextResponse.json(
      { error: "Open Banking is not configured" },
      { status: 503 }
    );
  }

  try {
    const summary = await syncActiveConnections(40);
    return NextResponse.json(summary);
  } catch (error) {
    console.error("Cron sync error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Sync failed" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  return GET(request);
}
