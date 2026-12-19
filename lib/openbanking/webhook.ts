import { createHash, createPublicKey, createVerify, timingSafeEqual } from "node:crypto";
import { getPlaidEnv } from "@/lib/openbanking/config";
import { getPlaidWebhookVerificationKey } from "@/lib/openbanking/plaid";

interface JwtHeader {
  alg?: string;
  kid?: string;
}

interface JwtPayload {
  iat?: number;
  request_body_sha256?: string;
}

function decodeBase64Url(value: string): Buffer {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const pad = padded.length % 4 === 0 ? "" : "=".repeat(4 - (padded.length % 4));
  return Buffer.from(padded + pad, "base64");
}

function parseJwtPart<T>(value: string): T {
  return JSON.parse(decodeBase64Url(value).toString("utf8")) as T;
}

function hashesMatch(expectedHex: string, body: string): boolean {
  const actual = createHash("sha256").update(body, "utf8").digest("hex");
  const left = Buffer.from(actual, "utf8");
  const right = Buffer.from(expectedHex, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function verifySharedSecret(request: Request, rawBody: string): boolean {
  const secret = process.env.PLAID_WEBHOOK_SECRET?.trim();
  if (!secret) return false;

  const headerSecret =
    request.headers.get("x-plaid-webhook-secret") ??
    request.headers.get("plaid-webhook-secret");
  if (headerSecret && headerSecret === secret) return true;

  const signature = request.headers.get("x-webhook-signature");
  if (!signature) return false;

  const digest = createHash("sha256")
    .update(`${secret}.${rawBody}`)
    .digest("hex");
  const left = Buffer.from(digest, "utf8");
  const right = Buffer.from(signature, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

async function verifyPlaidJwt(
  token: string,
  rawBody: string
): Promise<boolean> {
  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [headerPart, payloadPart, signaturePart] = parts;
  const header = parseJwtPart<JwtHeader>(headerPart);
  if (header.alg !== "ES256" || !header.kid) return false;

  const key = await getPlaidWebhookVerificationKey(header.kid);
  if (key.expired_at) return false;

  const publicKey = createPublicKey({
    key: {
      kty: key.kty,
      crv: key.crv,
      x: key.x,
      y: key.y,
    },
    format: "jwk",
  });

  const verifier = createVerify("SHA256");
  verifier.update(`${headerPart}.${payloadPart}`);
  verifier.end();

  const valid = verifier.verify(
    { key: publicKey, dsaEncoding: "ieee-p1363" },
    decodeBase64Url(signaturePart)
  );
  if (!valid) return false;

  const payload = parseJwtPart<JwtPayload>(payloadPart);
  if (!payload.iat || Math.abs(Date.now() / 1000 - payload.iat) > 5 * 60) {
    return false;
  }

  if (!payload.request_body_sha256) return false;
  return hashesMatch(payload.request_body_sha256, rawBody);
}

export async function verifyOpenBankingWebhook(
  request: Request,
  rawBody: string
): Promise<boolean> {
  const jwt = request.headers.get("plaid-verification");
  if (jwt) {
    try {
      if (await verifyPlaidJwt(jwt, rawBody)) return true;
    } catch (error) {
      console.error("Plaid webhook JWT verification failed:", error);
    }
  }

  if (verifySharedSecret(request, rawBody)) return true;

  const env = getPlaidEnv();
  const secretConfigured = Boolean(process.env.PLAID_WEBHOOK_SECRET?.trim());
  if (!secretConfigured && env === "sandbox") {
    return true;
  }

  return false;
}
