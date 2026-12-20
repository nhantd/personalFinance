import { NextResponse } from "next/server";
import { z } from "zod";
import {
  plaidErrorResponse,
  readJsonBody,
  requireOpenBankingReady,
  requireUser,
} from "@/lib/openbanking/http";
import { revalidateOpenBankingPaths } from "@/lib/openbanking/revalidate";
import { syncUserConnections } from "@/lib/openbanking/sync";

export const maxDuration = 60;

const bodySchema = z
  .object({
    connectionId: z.string().uuid().optional(),
  })
  .optional();

export async function POST(request: Request) {
  const unavailable = requireOpenBankingReady();
  if (unavailable) return unavailable;

  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const parsed = bodySchema.safeParse((await readJsonBody(request)) ?? {});
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const results = await syncUserConnections(
      auth.user.id,
      parsed.data?.connectionId
    );

    if (parsed.data?.connectionId && results.length === 0) {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 });
    }

    revalidateOpenBankingPaths();
    return NextResponse.json({ results });
  } catch (error) {
    console.error("Open Banking sync error:", error);
    return plaidErrorResponse(error);
  }
}
