"use client";

import {
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  ShieldCheck,
  ShieldX,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CLAIM_STATUS_CONFIG, POLICY_STATUS_CONFIG, fraudRiskLevel } from "@/lib/constants";
import { useUIStore } from "@/store/ui";
import type { ClaimStatus, PolicyStatus } from "@/types";
import { Badge } from "@/components/ui/badge";

const CLAIM_ICONS: Record<ClaimStatus, React.ComponentType<{ className?: string }>> = {
  submitted: FileCheck2,
  under_verification: Loader2,
  verified: ShieldCheck,
  approved: CheckCircle2,
  paid: CheckCircle2,
  info_requested: Clock,
  rejected: XCircle,
};

const TONE_VARIANT = {
  neutral: "neutral",
  info: "info",
  warning: "warning",
  success: "success",
  danger: "danger",
  primary: "primary",
} as const;

export function ClaimStatusBadge({
  status,
  className,
  showIcon = true,
}: {
  status: ClaimStatus;
  className?: string;
  showIcon?: boolean;
}) {
  const meta = CLAIM_STATUS_CONFIG[status];
  const Icon = CLAIM_ICONS[status];
  return (
    <Badge variant={TONE_VARIANT[meta.tone]} className={className} title={meta.description}>
      {showIcon && <Icon className={cn(status === "under_verification" && "animate-spin")} />}
      {meta.label}
    </Badge>
  );
}

export function PolicyStatusBadge({
  status,
  className,
}: {
  status: PolicyStatus;
  className?: string;
}) {
  const meta = POLICY_STATUS_CONFIG[status];
  return (
    <Badge variant={TONE_VARIANT[meta.tone]} className={className} title={meta.description}>
      {meta.label}
    </Badge>
  );
}

export function VerifiedOnChainBadge({ className }: { className?: string }) {
  return (
    <Badge variant="success" className={cn("gap-1", className)}>
      <ShieldCheck />
      Verified on-chain
    </Badge>
  );
}

export function FraudRiskBadge({ score, className }: { score: number; className?: string }) {
  const { fraudHighThreshold, fraudMediumThreshold } = useUIStore((state) => state.settings);
  const risk = fraudRiskLevel(score, { high: fraudHighThreshold, medium: fraudMediumThreshold });
  const Icon = risk.tone === "danger" ? ShieldX : ShieldCheck;
  return (
    <Badge variant={risk.tone} className={className}>
      <Icon />
      {risk.label} · {score}
    </Badge>
  );
}
