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

const bodySchema = z
  .object({
    connectionId: z.string().uuid().optional(),
    redirectUri: z.string().url().optional(),
  })
  .optional();

export async function POST(request: Request) {
  const unavailable = requirePlaidConfigured();
  if (unavailable) return unavailable;

  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const parsed = bodySchema.safeParse((await readJsonBody(request)) ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const provider = getOpenBankingProvider();
    const redirectUri = parsed.data?.redirectUri;

    if (parsed.data?.connectionId) {
      const { accessToken } = await loadConnectionAccessToken(
        parsed.data.connectionId,
        auth.user.id
      );
      const token = await provider.createUpdateLinkToken(accessToken, {
        userId: auth.user.id,
        redirectUri,
      });
      return NextResponse.json(token);
    }

    const token = await provider.createLinkToken({
      userId: auth.user.id,
      redirectUri,
    });
    return NextResponse.json(token);
  } catch (error) {
    console.error("Open Banking link token error:", error);
    if (error instanceof Error && error.message === "Connection not found") {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    }
    return plaidErrorResponse(error);
  }
}
