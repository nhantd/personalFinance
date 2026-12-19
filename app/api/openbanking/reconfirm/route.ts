import { NextResponse } from "next/server";
import { z } from "zod";
import { getOpenBankingProvider } from "@/lib/openbanking";
import {
  plaidErrorResponse,
  readJsonBody,
  requirePlaidConfigured,
  requireUser,
} from "@/lib/openbanking/http";
import { loadConnectionAccessToken } from "@/lib/openbanking/sync";

export const maxDuration = 30;

const bodySchema = z.object({
  connectionId: z.string().uuid(),
  redirectUri: z.string().url().optional(),
});

export async function POST(request: Request) {
  const unavailable = requirePlaidConfigured();
  if (unavailable) return unavailable;

  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const parsed = bodySchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "connectionId is required" },
      { status: 400 }
    );
  }

  try {
    const { accessToken } = await loadConnectionAccessToken(
      parsed.data.connectionId,
      auth.user.id
    );
    const token = await getOpenBankingProvider().createUpdateLinkToken(
      accessToken,
      {
        userId: auth.user.id,
        redirectUri: parsed.data.redirectUri,
      }
    );
    return NextResponse.json(token);
  } catch (error) {
    console.error("Open Banking reconfirm error:", error);
    if (error instanceof Error && error.message === "Connection not found") {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    }
    return plaidErrorResponse(error);
  }
}
