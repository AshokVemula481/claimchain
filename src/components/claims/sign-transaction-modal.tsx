"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Fuel, Loader2, Wallet, XCircle } from "lucide-react";
import { walletService } from "@/services";
import { APP_CONFIG } from "@/lib/constants";
import { formatEth, truncateHash } from "@/lib/format";
import type { TxResult } from "@/lib/chain/tx";
import { CopyButton } from "@/components/common/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";

type Phase = "confirm" | "signing" | "waiting" | "submitted" | "success" | "error";

export interface SignResult {
  href: string;
  label: string;
}

export interface SignWriteResult {
  receipt: TxResult;
  committed?: SignResult;
}

export type SignWrite = (hooks: {
  onSubmitted: (txHash: string) => void;
}) => Promise<SignWriteResult>;

export function SignTransactionModal({
  open,
  onOpenChange,
  to,
  valueEth,
  description,
  onCommitted,
  write,
  allowFailSimulation = true,
  confirmLabel = "Sign & confirm",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  to: string;
  valueEth: number;
  description: string;
  onCommitted?: (txHash: string) => Promise<SignResult | void>;
  write?: SignWrite;
  allowFailSimulation?: boolean;
  confirmLabel?: string;
}) {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("confirm");
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [result, setResult] = useState<{
    txHash: string;
    blockNumber: number;
    gasUsed: number;
  } | null>(null);
  const [signResult, setSignResult] = useState<SignResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setPhase("confirm");
    setResult(null);
    setSignResult(null);
    setError(null);
    setSimulateFailure(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) setTimeout(reset, 200);
    onOpenChange(next);
  };

  const handleSign = async () => {
    setPhase(write ? "waiting" : "signing");
    setError(null);
    try {
      if (write) {
        const outcome = await write({
          onSubmitted: (txHash) => {
            setResult({ txHash, blockNumber: 0, gasUsed: 0 });
            setPhase("submitted");
          },
        });
        setResult(outcome.receipt);
        setSignResult(outcome.committed ?? null);
      } else {
        const signed = await walletService.signTransaction(
          { to, valueEth, description },
          simulateFailure,
        );
        const committed = await onCommitted?.(signed.txHash);
        setResult(signed);
        setSignResult(committed ?? null);
      }
      setPhase("success");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Transaction failed. Please try again.");
      setPhase("error");
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md" hideClose>
        <AnimatePresence mode="wait">
          {phase === "confirm" && (
            <motion.div
              key="confirm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <DialogHeader>
                <div className="mb-1 flex h-12 w-12 items-center justify-center rounded-2xl gradient-primary text-white shadow-glow">
                  <Wallet className="h-5 w-5" />
                </div>
                <DialogTitle>Confirm transaction</DialogTitle>
                <DialogDescription>
                  {write
                    ? "Review this transaction. The connected dev wallet signs it and sends it to Hardhat Local."
                    : "Review and sign this transaction in your wallet. This demo simulates the signature."}
                </DialogDescription>
              </DialogHeader>

              <div className="my-5 space-y-3 rounded-xl border border-border bg-secondary/30 p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Action</span>
                  <span className="text-right font-medium text-foreground">{description}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">To</span>
                  <span className="font-mono text-xs text-foreground">
                    {truncateHash(to, 12, 8)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted-foreground">Network</span>
                  <span className="text-foreground">{APP_CONFIG.chainName}</span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-1.5 text-muted-foreground">
                    <Fuel className="h-3.5 w-3.5" />
                    Est. gas
                  </span>
                  <span className="text-foreground">~0.0008 {APP_CONFIG.nativeCurrency}</span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                  <span className="text-muted-foreground">Value</span>
                  <span className="font-medium text-foreground">{formatEth(valueEth)}</span>
                </div>
              </div>

              {allowFailSimulation && !write && (
                <div className="mb-4 flex items-center justify-between rounded-xl border border-border p-3">
                  <Label htmlFor="simulate-fail" className="text-xs text-muted-foreground">
                    Simulate a rejected signature
                  </Label>
                  <Switch
                    id="simulate-fail"
                    checked={simulateFailure}
                    onCheckedChange={setSimulateFailure}
                  />
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="ghost" onClick={() => handleOpenChange(false)}>
                  Cancel
                </Button>
                <Button variant="gradient" onClick={handleSign}>
                  {confirmLabel}
                </Button>
              </div>
            </motion.div>
          )}

          {phase === "signing" && (
            <motion.div
              key="signing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4 py-10 text-center"
            >
              <span className="relative flex h-16 w-16 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full gradient-primary text-white">
                  <Loader2 className="h-7 w-7 animate-spin" />
                </span>
              </span>
              <div>
                <p className="font-display text-base font-semibold">Waiting for confirmation</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Broadcasting transaction to {APP_CONFIG.chainName}…
                </p>
              </div>
            </motion.div>
          )}

          {phase === "waiting" && (
            <motion.div
              key="waiting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4 py-10 text-center"
            >
              <span className="relative flex h-16 w-16 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full gradient-primary text-white">
                  <Loader2 className="h-7 w-7 animate-spin" />
                </span>
              </span>
              <div>
                <p className="font-display text-base font-semibold">Sending transaction</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Signing with the connected dev wallet…
                </p>
              </div>
            </motion.div>
          )}

          {phase === "submitted" && result && (
            <motion.div
              key="submitted"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4 py-8 text-center"
            >
              <span className="relative flex h-16 w-16 items-center justify-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
                <span className="relative flex h-16 w-16 items-center justify-center rounded-full gradient-primary text-white">
                  <Loader2 className="h-7 w-7 animate-spin" />
                </span>
              </span>
              <div>
                <p className="font-display text-base font-semibold">Transaction submitted</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Waiting for the transaction to be mined…
                </p>
              </div>
              <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-xs">
                <span className="truncate font-mono text-muted-foreground">
                  {truncateHash(result.txHash, 14, 10)}
                </span>
                <CopyButton value={result.txHash} label="Copy tx hash" />
              </div>
            </motion.div>
          )}

          {phase === "success" && result && (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-4 py-6 text-center"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success/12 text-success">
                <CheckCircle2 className="h-8 w-8" />
              </span>
              <div>
                <p className="font-display text-lg font-semibold">Transaction confirmed</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Block #{result.blockNumber.toLocaleString()} · {result.gasUsed.toLocaleString()}{" "}
                  gas
                </p>
              </div>
              <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-secondary/30 p-3 text-xs">
                <span className="font-mono text-muted-foreground">
                  {truncateHash(result.txHash, 14, 10)}
                </span>
                <CopyButton value={result.txHash} label="Copy tx hash" />
              </div>
              <Button
                variant="gradient"
                className="w-full"
                onClick={() => {
                  if (signResult) {
                    router.push(signResult.href);
                    if (write) handleOpenChange(false);
                  } else {
                    handleOpenChange(false);
                  }
                }}
              >
                {signResult?.label ?? "Done"}
                <ArrowRight />
              </Button>
            </motion.div>
          )}

          {phase === "error" && (
            <motion.div
              key="error"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-col items-center gap-4 py-6 text-center"
            >
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/12 text-destructive">
                <XCircle className="h-8 w-8" />
              </span>
              <div>
                <p className="font-display text-lg font-semibold">Transaction failed</p>
                <p className="mt-1 max-w-xs text-sm text-muted-foreground">{error}</p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:flex-row">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => handleOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button variant="gradient" className="flex-1" onClick={handleSign}>
                  Try again
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
