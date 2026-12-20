"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { usePlaidLink } from "react-plaid-link";
import { Landmark } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { brandClasses } from "@/lib/brand";
import { cn } from "@/lib/utils";

const UNCONFIGURED_MESSAGE =
  "Open Banking isn’t configured yet. Sandbox keys are needed before banks can be connected.";

interface ConnectBankButtonProps {
  connectionId?: string;
  label?: string;
  variant?: "default" | "outline";
  className?: string;
  onUnconfigured?: () => void;
  onSuccess?: () => void;
}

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
  const [loading, setLoading] = useState(false);
  const [unconfigured, setUnconfigured] = useState(false);

  const finishSuccess = useCallback(() => {
    setToken(null);
    onConnected?.();
    router.refresh();
  }, [onConnected, router]);

  const onSuccess = useCallback(
    async (publicToken: string | null, metadata: unknown) => {
      setLoading(true);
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

        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(
            typeof data.error === "string" ? data.error : "Could not finish connecting your bank",
          );
        }

        toast.success(connectionId ? "Bank access refreshed" : "Bank connected");
        finishSuccess();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not finish connecting your bank");
      } finally {
        setLoading(false);
      }
    },
    [connectionId, finishSuccess, onUnconfigured],
  );

  const { open, ready } = usePlaidLink({
    token,
    onSuccess,
    onExit: () => {
      setToken(null);
      setLoading(false);
    },
  });

  useEffect(() => {
    if (token && ready) {
      open();
    }
  }, [token, ready, open]);

  async function startLink() {
    setLoading(true);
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
        setLoading(false);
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

      setToken(linkToken);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start Open Banking");
      setLoading(false);
    }
  }

  if (unconfigured) {
    return (
      <p className="max-w-sm text-sm text-muted-foreground">{UNCONFIGURED_MESSAGE}</p>
    );
  }

  return (
    <Button
      type="button"
      variant={variant}
      onClick={() => void startLink()}
      disabled={loading}
      className={cn(variant === "default" && brandClasses.btnPrimary, className)}
    >
      <Landmark className="h-3.5 w-3.5" />
      {loading ? "Opening…" : (label ?? (connectionId ? "Re-consent" : "Connect your bank"))}
    </Button>
  );
}
