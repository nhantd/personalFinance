export type PlaidEnvName = "sandbox" | "development" | "production";

export interface PlaidConfig {
  clientId: string;
  secret: string;
  env: PlaidEnvName;
  products: string[];
}

function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function getPlaidEnv(): PlaidEnvName {
  const raw = (readEnv("PLAID_ENV") ?? "sandbox").toLowerCase();
  if (raw === "development" || raw === "production" || raw === "sandbox") {
    return raw;
  }
  return "sandbox";
}

export function getPlaidProducts(): string[] {
  const raw = readEnv("PLAID_PRODUCTS") ?? "transactions";
  return raw
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

export function isPlaidConfigured(): boolean {
  return Boolean(readEnv("PLAID_CLIENT_ID") && readEnv("PLAID_SECRET"));
}

export function getPlaidConfig(): PlaidConfig | null {
  const clientId = readEnv("PLAID_CLIENT_ID");
  const secret = readEnv("PLAID_SECRET");
  if (!clientId || !secret) return null;

  return {
    clientId,
    secret,
    env: getPlaidEnv(),
    products: getPlaidProducts(),
  };
}

export function isOpenBankingEncryptionConfigured(): boolean {
  return Boolean(readEnv("OPENBANKING_TOKEN_ENCRYPTION_KEY"));
}

export function getCronSecret(): string | null {
  return readEnv("CRON_SECRET") ?? null;
}
