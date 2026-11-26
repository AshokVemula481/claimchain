import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { Claim } from "@/types";
import { formatCurrency, formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

export function ActivityFeed({
  claims,
  hrefBase,
  className,
}: {
  claims: Claim[];
  hrefBase: string;
  className?: string;
}) {
  return (
    <ul className={cn("space-y-1", className)}>
      {claims.map((claim) => (
        <li key={claim.id}>
          <Link
            href={`${hrefBase}/${claim.id}`}
            className="group flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-secondary/50"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary font-mono text-[10px] font-semibold text-muted-foreground">
              {claim.policyType.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{claim.claimNumber}</p>
              <p className="truncate text-xs text-muted-foreground">{claim.description}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-sm font-medium text-foreground">
                {formatCurrency(claim.amount, claim.currency)}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {formatRelativeTime(claim.updatedAt)}
              </span>
            </div>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
