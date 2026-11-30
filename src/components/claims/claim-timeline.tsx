"use client";

import { motion } from "framer-motion";
import { Check, CircleDashed } from "lucide-react";
import type { Claim, ClaimStatus } from "@/types";
import { CLAIM_STATUS_CONFIG, CLAIM_STATUS_ORDER } from "@/lib/constants";
import { formatDateTime, truncateHash } from "@/lib/format";
import { CopyButton } from "@/components/common/copy-button";
import { cn } from "@/lib/utils";

interface DisplayStep {
  status: ClaimStatus;
  label: string;
  actorName: string;
  timestamp: string | null;
  note?: string;
  txHash?: string;
  state: "complete" | "current" | "pending";
}

export function ClaimTimeline({ claim, className }: { claim: Claim; className?: string }) {
  const reached = new Map(claim.timeline.map((step) => [step.status, step]));
  const isTerminal = claim.status === "rejected" || claim.status === "info_requested";

  const steps: DisplayStep[] = [];

  if (isTerminal) {
    claim.timeline.forEach((step, idx) => {
      steps.push({
        status: step.status,
        label: step.label,
        actorName: step.actorName,
        timestamp: step.timestamp,
        note: step.note,
        txHash: step.txHash,
        state: idx === claim.timeline.length - 1 ? "current" : "complete",
      });
    });
  } else {
    CLAIM_STATUS_ORDER.forEach((status) => {
      const step = reached.get(status);
      if (step) {
        steps.push({
          status,
          label: step.label,
          actorName: step.actorName,
          timestamp: step.timestamp,
          note: step.note,
          txHash: step.txHash,
          state: status === claim.status ? "current" : "complete",
        });
      } else {
        steps.push({
          status,
          label: CLAIM_STATUS_CONFIG[status].label,
          actorName: "—",
          timestamp: null,
          note: undefined,
          txHash: undefined,
          state: "pending",
        });
      }
    });
  }

  return (
    <ol className={cn("relative space-y-0", className)}>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <motion.li
            key={`${step.status}-${index}`}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.08, duration: 0.4 }}
            className="relative flex gap-4 pb-6 last:pb-0"
          >
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ring-4 ring-card",
                  step.state === "complete" && "border-success bg-success text-white",
                  step.state === "current" &&
                    "border-primary bg-primary text-white animate-pulse-ring",
                  step.state === "pending" && "border-border bg-secondary text-muted-foreground",
                )}
              >
                {step.state === "complete" ? (
                  <Check className="h-4 w-4" strokeWidth={3} />
                ) : step.state === "current" ? (
                  <span className="h-2.5 w-2.5 rounded-full bg-white" />
                ) : (
                  <CircleDashed className="h-4 w-4" />
                )}
              </span>
              {!isLast && (
                <span
                  className={cn(
                    "mt-1 w-0.5 flex-1 rounded-full",
                    step.state === "complete" ? "bg-success/40" : "bg-border",
                  )}
                />
              )}
            </div>

            <div className="flex-1 pb-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p
                  className={cn(
                    "text-sm font-semibold",
                    step.state === "pending" ? "text-muted-foreground" : "text-foreground",
                  )}
                >
                  {step.label}
                </p>
                {step.state === "current" && (
                  <span className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                    Current
                  </span>
                )}
              </div>

              {step.timestamp ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDateTime(step.timestamp)} · by{" "}
                  <span className="text-foreground/80">{step.actorName}</span>
                </p>
              ) : (
                <p className="mt-0.5 text-xs text-muted-foreground">Pending</p>
              )}

              {step.note && (
                <p className="mt-1.5 rounded-lg bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
                  {step.note}
                </p>
              )}

              {step.txHash && (
                <div className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                  <span className="font-mono">tx {truncateHash(step.txHash)}</span>
                  <CopyButton value={step.txHash} label="Copy transaction hash" />
                </div>
              )}
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}
