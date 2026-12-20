"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { usePlaidLink } from "react-plaid-link";
import { Landmark } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

const UNCONFIGURED_MESSAGE =
  "Open Banking isn’t configured yet. Sandbox keys are needed before banks can be connected.";

const LINK_TOKEN_STORAGE_KEY = "monae.plaid.link_token";
const LINK_CONNECTION_STORAGE_KEY = "monae.plaid.connection_id";

type LinkPhase = "idle" | "opening" | "connecting";

interface ConnectBankButtonProps {
  connectionId?: string;
  label?: string;
  variant?: "default" | "outline";
  className?: string;
  onUnconfigured?: () => void;
  onSuccess?: () => void;
}

function readStoredLinkToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(LINK_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function storeLinkSession(token: string, connectionId?: string) {
  try {
    sessionStorage.setItem(LINK_TOKEN_STORAGE_KEY, token);
    if (connectionId) {
      sessionStorage.setItem(LINK_CONNECTION_STORAGE_KEY, connectionId);
    } else {
      sessionStorage.removeItem(LINK_CONNECTION_STORAGE_KEY);
    }
  } catch {
    // sessionStorage may be unavailable; OAuth resume just won't work.
  }
}

function clearLinkSession() {
  try {
    sessionStorage.removeItem(LINK_TOKEN_STORAGE_KEY);
    sessionStorage.removeItem(LINK_CONNECTION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function isOAuthRedirect(): boolean {
  if (typeof window === "undefined") return false;
  return window.location.href.includes("oauth_state_id=");
}

function readStoredConnectionId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(LINK_CONNECTION_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Only one ConnectBankButton instance should resume OAuth after redirect. */
let oauthResumeClaimed = false;

export function ConnectBankButton({
  connectionId,
  label,
  variant = "default",
  className,
  onUnconfigured,
  onSuccess: onConnected,
}: ConnectBankButtonProps) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [phase, setPhase] = useState<LinkPhase>("idle");
  const [unconfigured, setUnconfigured] = useState(false);
  const [oauthRedirectUri, setOauthRedirectUri] = useState<string | undefined>(
    undefined,
  );

  const resetLinkState = useCallback(() => {
    setToken(null);
    setPhase("idle");
    setOauthRedirectUri(undefined);
    clearLinkSession();
    oauthResumeClaimed = false;
  }, []);

  // Resume Plaid Link after UK Open Banking OAuth redirects back to /accounts.
  useEffect(() => {
    if (!isOAuthRedirect() || oauthResumeClaimed) return;
    const stored = readStoredLinkToken();
    if (!stored) return;

    const storedConnectionId = readStoredConnectionId();
    // Re-consent buttons should only resume their own OAuth session.
    if (connectionId) {
      if (storedConnectionId !== connectionId) return;
    } else if (storedConnectionId) {
      return;
    }

    oauthResumeClaimed = true;
    setOauthRedirectUri(window.location.href);
    setToken(stored);
    setPhase("opening");
  }, [connectionId]);

  const finishSuccess = useCallback(() => {
    setToken(null);
    onConnected?.();
    router.refresh();
  }, [onConnected, router]);

  const onSuccess = useCallback(
    async (publicToken: string | null, metadata: unknown) => {
      setPhase("connecting");
      try {
        if (!publicToken && connectionId) {
          const syncRes = await fetch("/api/openbanking/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ connectionId }),
          });
          if (!syncRes.ok) {
            const data = await syncRes.json().catch(() => ({}));
            throw new Error(
              typeof data.error === "string" ? data.error : "Could not refresh bank access",
            );
          }
          toast.success("Bank access refreshed");
          resetLinkState();
          finishSuccess();
          return;
        }

        if (!publicToken) {
          toast.error("Bank connection did not complete");
          return;
        }

        const res = await fetch("/api/openbanking/exchange", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            public_token: publicToken,
            metadata,
            ...(connectionId ? { connectionId } : {}),
          }),
        });

        if (res.status === 503) {
          setUnconfigured(true);
          onUnconfigured?.();
          return;
        }

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            typeof data.error === "string" ? data.error : "Could not finish connecting your bank",
          );
        }

        const syncStatus =
          typeof data?.sync?.status === "string" ? data.sync.status : null;
        if (syncStatus === "error" || syncStatus === "revoked") {
          toast.error(
            typeof data?.sync?.error === "string"
              ? data.sync.error
              : "Bank linked but sync failed. Try Sync now.",
          );
        } else {
          toast.success(connectionId ? "Bank access refreshed" : "Bank connected");
        }

        resetLinkState();
        // Refresh server components and client connection state immediately.
        finishSuccess();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not finish connecting your bank");
      } finally {
        // Always clear opening/connecting state after Link completes.
        setPhase("idle");
        setToken(null);
        setOauthRedirectUri(undefined);
        clearLinkSession();
      }
    },
    [connectionId, finishSuccess, onUnconfigured, resetLinkState],
  );

  const onExit = useCallback(() => {
    resetLinkState();
  }, [resetLinkState]);

  const config = useMemo(
    () => ({
      token,
      onSuccess,
      onExit,
      ...(oauthRedirectUri ? { receivedRedirectUri: oauthRedirectUri } : {}),
    }),
    [token, onSuccess, onExit, oauthRedirectUri],
  );

  const { open, ready } = usePlaidLink(config);

  useEffect(() => {
    if (token && ready) {
      open();
    }
  }, [token, ready, open]);

  // Safety net: if Link never becomes ready after a token is fetched, unlock the button.
  useEffect(() => {
    if (!token || phase !== "opening") return;
    const timer = window.setTimeout(() => {
      if (!ready) {
        toast.error("Open Banking took too long to open. Please try again.");
        resetLinkState();
      }
    }, 45_000);
    return () => window.clearTimeout(timer);
  }, [token, phase, ready, resetLinkState]);

  async function startLink() {
    setPhase("opening");
    setUnconfigured(false);
    try {
      const res = await fetch("/api/openbanking/link-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(connectionId ? { connectionId } : {}),
      });

      if (res.status === 503 || res.status === 404) {
        setUnconfigured(true);
        onUnconfigured?.();
        setPhase("idle");
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "Could not start Open Banking",
        );
      }

      const linkToken =
        (typeof data.link_token === "string" && data.link_token) ||
        (typeof data.linkToken === "string" && data.linkToken) ||
        null;

      if (!linkToken) {
        throw new Error("Open Banking did not return a link token");
      }

      storeLinkSession(linkToken, connectionId);
      setOauthRedirectUri(undefined);
      setToken(linkToken);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start Open Banking");
      resetLinkState();
    }
  }

  if (unconfigured) {
    return (
      <p className="max-w-sm text-sm text-muted-foreground">{UNCONFIGURED_MESSAGE}</p>
    );
  }

  const busy = phase !== "idle";
  const busyLabel = phase === "connecting" ? "Connecting…" : "Opening…";

  return (
    <Button
      type="button"
      variant={variant}
      onClick={() => void startLink()}
      disabled={busy}
      className={cn(variant === "default" && brandClasses.btnPrimary, className)}
    >
      <Landmark className="h-3.5 w-3.5" />
      {busy ? busyLabel : (label ?? (connectionId ? "Re-consent" : "Connect your bank"))}
    </Button>
  );
}
