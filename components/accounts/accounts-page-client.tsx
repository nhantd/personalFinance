"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { ConnectBankButton } from "@/components/accounts/connect-bank-button";
import { EditorialCard } from "@/components/ui/editorial-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { formatCurrencyPlain } from "@/lib/finance/aggregates";
import { CurrencyBadge } from "@/components/ui/currency-badge";
import { groupAccountsByBucket } from "@/lib/finance/account-classification";
import { consentNeedsAttention, daysUntil } from "@/lib/openbanking/connections";
import type { Account, BankConnection, Currency } from "@/lib/types/database";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

interface AccountsPageClientProps {
  accounts: Account[];
  connections: BankConnection[];
  defaultCurrency: Currency;
}

function formatWhen(value: string | null): string {
  if (!value) return "Not synced yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function statusLabel(status: string): string {
  return status.replace(/_/g, " ");
}

function AccountRows({
  accounts,
  defaultCurrency,
}: {
  accounts: Account[];
  defaultCurrency: Currency;
}) {
  return (
    <div className="divide-y divide-border/60">
      {accounts.map((account) => {
        const mask = account.mask ? `•••• ${account.mask}` : null;
        const typeLabel = account.account_type ?? "Account";
        const current = account.current_balance;
        const available = account.available_balance;
        return (
          <div
            key={account.id}
            className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium">{account.name}</p>
              <p className="text-xs text-muted-foreground">
                {[account.institution, typeLabel, mask].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm">
                {current == null
                  ? "—"
                  : formatCurrencyPlain(Number(current), account.currency)}
              </p>
              {available != null && (
                <p className="text-[10px] text-muted-foreground">
                  Available {formatCurrencyPlain(Number(available), account.currency)}
                </p>
              )}
              {account.currency !== defaultCurrency && (
                <p className="mt-0.5 flex justify-end">
                  <CurrencyBadge code={account.currency} />
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function AccountsPageClient({
  accounts: initialAccounts,
  connections: initialConnections,
  defaultCurrency,
}: AccountsPageClientProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unconfigured, setUnconfigured] = useState(false);
  const [accounts, setAccounts] = useState(initialAccounts);
  const [connections, setConnections] = useState(initialConnections);
  const grouped = groupAccountsByBucket(accounts);

  useEffect(() => {
    setAccounts(initialAccounts);
    setConnections(initialConnections);
  }, [initialAccounts, initialConnections]);

  async function refreshConnections() {
    try {
      const res = await fetch("/api/openbanking/connections");
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data || !Array.isArray(data.connections)) return;

      const nextConnections = data.connections as Array<
        BankConnection & { accounts?: Account[] }
      >;
      setConnections(
        nextConnections.map(({ accounts: _ignored, ...connection }) => connection)
      );
      setAccounts(
        nextConnections.flatMap((connection) =>
          (connection.accounts ?? []).map((account) => ({
            ...account,
            user_id: account.user_id ?? "",
            created_at: account.created_at ?? "",
            balance_as_of: account.balance_as_of ?? null,
            connection_id: account.connection_id ?? connection.id,
            provider_account_id: account.provider_account_id ?? null,
          }))
        )
      );
    } catch {
      // Soft refresh via router below is the fallback.
    }

    startTransition(() => {
      router.refresh();
    });
  }

  async function disconnect(connectionId: string) {
    setBusyId(connectionId);
    try {
      const res = await fetch(`/api/openbanking/connections?id=${encodeURIComponent(connectionId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Could not disconnect");
      }
      setConnections((prev) => prev.filter((c) => c.id !== connectionId));
      setAccounts((prev) => prev.filter((a) => a.connection_id !== connectionId));
      toast.success("Bank disconnected");
      await refreshConnections();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not disconnect");
    } finally {
      setBusyId(null);
    }
  }

  async function postAction(path: string, connectionId: string, success: string) {
    setBusyId(connectionId);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connectionId }),
      });

      if (res.status === 503 || res.status === 404) {
        setUnconfigured(true);
        toast.message(
          "Open Banking isn’t configured yet. Sandbox keys are needed before banks can be connected.",
        );
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Request failed");
      }

      toast.success(success);
      await refreshConnections();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-light tracking-tight">Accounts</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Connect your bank in about 60 seconds with read-only Open Banking. We never see your
            bank password, and you can revoke access anytime.
          </p>
        </div>
        <ConnectBankButton
          onUnconfigured={() => setUnconfigured(true)}
          onSuccess={() => void refreshConnections()}
        />
      </div>

      {unconfigured && (
        <div className={cn(brandClasses.mockCard, "p-4")}>
          <p className="text-sm text-muted-foreground">
            Open Banking isn’t configured yet. Sandbox keys are needed before banks can be
            connected. Previously uploaded statements remain available in Transactions.
          </p>
        </div>
      )}

      <EditorialCard
        title="Bank connections"
        index="LINK"
        subtitle={
          connections.length === 0
            ? "No banks connected yet"
            : `${connections.length} connection${connections.length === 1 ? "" : "s"}`
        }
      >
        {connections.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Connect a bank to sync balances and transactions automatically. Access is read-only
              and can be disconnected whenever you like.
            </p>
            <ConnectBankButton
              variant="outline"
              onUnconfigured={() => setUnconfigured(true)}
              onSuccess={() => void refreshConnections()}
            />
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {connections.map((connection) => {
              const expiryDays = daysUntil(connection.consent_expires_at);
              const needsConsent = consentNeedsAttention(
                connection.consent_expires_at,
                connection.status,
              );
              const showLoginRequired =
                connection.status === "error" &&
                typeof connection.error === "string" &&
                /ITEM_LOGIN_REQUIRED|INVALID_CREDENTIALS|USER_SETUP_REQUIRED/i.test(
                  connection.error,
                );
              return (
                <div
                  key={connection.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-medium">
                      {connection.institution_name ?? "Connected bank"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Last synced {formatWhen(connection.last_synced_at)}
                    </p>
                    {needsConsent && (
                      <p className="mt-1 text-xs text-destructive">
                        Consent expires
                        {expiryDays != null
                          ? ` in ${Math.max(expiryDays, 0)} day${expiryDays === 1 ? "" : "s"}`
                          : ""}
                        . Re-consent to keep syncing.
                      </p>
                    )}
                    {showLoginRequired && !needsConsent && (
                      <p className="mt-1 text-xs text-destructive">
                        Bank login required. Re-consent to restore syncing.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="capitalize">
                      {statusLabel(connection.status)}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === connection.id}
                      onClick={() =>
                        void postAction(
                          "/api/openbanking/sync",
                          connection.id,
                          "Sync requested",
                        )
                      }
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Sync now
                    </Button>
                    {(needsConsent || showLoginRequired) && (
                      <ConnectBankButton
                        connectionId={connection.id}
                        variant="outline"
                        label="Re-consent"
                        onUnconfigured={() => setUnconfigured(true)}
                        onSuccess={() => void refreshConnections()}
                      />
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      disabled={busyId === connection.id}
                      onClick={() => void disconnect(connection.id)}
                    >
                      Disconnect
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </EditorialCard>

      {accounts.length === 0 ? (
        <EditorialCard title="Linked accounts" index="LIST" subtitle="0 accounts">
          <p className="text-sm text-muted-foreground">
            Accounts appear here after you connect a bank.
          </p>
        </EditorialCard>
      ) : (
        <>
          {grouped.cash.length > 0 && (
            <EditorialCard
              title="Cash"
              index="CASH"
              subtitle={`${grouped.cash.length} account${grouped.cash.length === 1 ? "" : "s"}`}
            >
              <AccountRows accounts={grouped.cash} defaultCurrency={defaultCurrency} />
            </EditorialCard>
          )}
          {grouped.investment.length > 0 && (
            <EditorialCard
              title="Investments & Pensions"
              index="INV"
              subtitle={`${grouped.investment.length} account${grouped.investment.length === 1 ? "" : "s"}`}
            >
              <AccountRows accounts={grouped.investment} defaultCurrency={defaultCurrency} />
            </EditorialCard>
          )}
          {grouped.liability.length > 0 && (
            <EditorialCard
              title="Credit & Loans"
              index="DEBT"
              subtitle={`${grouped.liability.length} account${grouped.liability.length === 1 ? "" : "s"}`}
            >
              <AccountRows accounts={grouped.liability} defaultCurrency={defaultCurrency} />
            </EditorialCard>
          )}
        </>
      )}

      <p className="text-xs text-muted-foreground">
        Previously uploaded statements remain available in Transactions.
      </p>
    </div>
  );
}
