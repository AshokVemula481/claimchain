"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2, ShieldCheck, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { WalletProvider } from "@/types";
import { truncateAddress } from "@/lib/format";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PROVIDERS: {
  id: WalletProvider;
  name: string;
  description: string;
  glyph: string;
  accent: string;
}[] = [
  {
    id: "metamask",
    name: "MetaMask",
    description: "Connect to your browser wallet",
    glyph: "🦊",
    accent: "from-orange-500/20 to-amber-500/10",
  },
  {
    id: "walletconnect",
    name: "WalletConnect",
    description: "Scan with any mobile wallet",
    glyph: "🔗",
    accent: "from-sky-500/20 to-blue-500/10",
  },
  {
    id: "coinbase",
    name: "Coinbase Wallet",
    description: "Browser extension or mobile app",
    glyph: "🔵",
    accent: "from-indigo-500/20 to-violet-500/10",
  },
];

export function WalletConnectors({
  redirectTo,
  onConnected,
  showAttemptLater,
}: {
  redirectTo?: string;
  onConnected?: () => void;
  showAttemptLater?: boolean;
}) {
  const router = useRouter();
  const { connect, isConnecting, setRole, wallet } = useSessionStore();
  const { setConnectModalOpen } = useUIStore();
  const [pending, setPending] = useState<WalletProvider | null>(null);

  const handleConnect = async (provider: WalletProvider) => {
    setPending(provider);
    try {
      const connected = await connect(provider);
      toast.success("Wallet connected", {
        description: truncateAddress(connected.address, 8, 6),
      });
      await setRole("customer");
      onConnected?.();
      if (redirectTo) router.push(redirectTo);
    } catch (error) {
      toast.error("Connection failed", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setPending(null);
    }
  };

  if (wallet) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-center gap-3 rounded-xl border border-success/25 bg-success/5 p-4"
      >
        <CheckCircle2 className="h-5 w-5 text-success" />
        <div className="text-sm">
          <p className="font-medium text-foreground">Wallet connected</p>
          <p className="font-mono text-xs text-muted-foreground">
            {truncateAddress(wallet.address, 8, 6)}
          </p>
        </div>
      </motion.div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="space-y-2.5">
        {PROVIDERS.map((provider) => (
          <button
            key={provider.id}
            type="button"
            disabled={isConnecting}
            onClick={() => handleConnect(provider.id)}
            className={cn(
              "group flex w-full items-center gap-4 rounded-xl border border-border bg-card p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift disabled:opacity-60",
              pending === provider.id && "border-primary/50",
            )}
          >
            <span
              className={cn(
                "flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-xl",
                provider.accent,
              )}
            >
              {provider.glyph}
            </span>
            <span className="flex-1">
              <span className="block text-sm font-semibold text-foreground">{provider.name}</span>
              <span className="block text-xs text-muted-foreground">{provider.description}</span>
            </span>
            {pending === provider.id ? (
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
            ) : (
              <span className="text-xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                Connect
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 rounded-xl bg-secondary/50 p-3 text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
        Read-only demo. No real keys, funds or contracts are ever used.
      </div>

      {showAttemptLater && (
        <Button variant="ghost" className="w-full" onClick={() => setConnectModalOpen(false)}>
          <Wallet />
          Maybe later
        </Button>
      )}
    </div>
  );
}
