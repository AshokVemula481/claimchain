import Link from "next/link";
import { HeartPulse, Car, Umbrella, Home, ArrowUpRight, ShieldCheck } from "lucide-react";
import type { Policy, PolicyType } from "@/types";
import { POLICY_TYPE_CONFIG } from "@/lib/constants";
import { formatCurrency, formatDate, truncateHash } from "@/lib/format";
import { PolicyStatusBadge } from "@/components/common/status-badge";
import { CopyButton } from "@/components/common/copy-button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export const POLICY_ICONS: Record<PolicyType, React.ComponentType<{ className?: string }>> = {
  health: HeartPulse,
  vehicle: Car,
  life: Umbrella,
  property: Home,
};

function termProgress(policy: Policy): number {
  const start = new Date(policy.startDate).getTime();
  const end = new Date(policy.endDate).getTime();
  const now = Date.now();
  if (now >= end) return 100;
  if (now <= start) return 0;
  return Math.round(((now - start) / (end - start)) * 100);
}

export function PolicyCard({ policy, className }: { policy: Policy; className?: string }) {
  const Icon = POLICY_ICONS[policy.type];
  const meta = POLICY_TYPE_CONFIG[policy.type];
  const progress = termProgress(policy);

  return (
    <article
      className={cn(
        "group relative overflow-hidden rounded-2xl border border-border bg-card p-5 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-lift",
        className,
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-gradient-to-br opacity-20 blur-2xl transition-opacity group-hover:opacity-40",
          meta.accent,
        )}
      />
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white",
              meta.accent,
            )}
          >
            <Icon className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">{meta.label}</p>
            <p className="font-mono text-xs text-muted-foreground">{policy.policyNumber}</p>
          </div>
        </div>
        <PolicyStatusBadge status={policy.status} />
      </div>

      <p className="mt-4 line-clamp-2 text-sm text-muted-foreground">{policy.assetDescription}</p>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-secondary/40 p-3">
          <p className="text-[11px] text-muted-foreground">Coverage</p>
          <p className="font-display text-sm font-semibold text-foreground">
            {formatCurrency(policy.coverageAmount, policy.currency, { compact: true })}
          </p>
        </div>
        <div className="rounded-xl bg-secondary/40 p-3">
          <p className="text-[11px] text-muted-foreground">Premium / yr</p>
          <p className="font-display text-sm font-semibold text-foreground">
            {formatCurrency(policy.premium, policy.currency)}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-1.5">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {formatDate(policy.startDate, "short")} — {formatDate(policy.endDate, "short")}
          </span>
          <span>{progress}% elapsed</span>
        </div>
        <Progress value={progress} className="h-1.5" />
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-success" />
          <span className="font-mono">{truncateHash(policy.hash, 8, 6)}</span>
          <CopyButton value={policy.hash} label="Copy policy hash" />
        </div>
        <Link
          href={`/customer/policies/${policy.id}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-primary transition-colors hover:text-primary/80"
        >
          Details
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </article>
  );
}
