"use client";

import type { ClaimStatus } from "@/types";
import { CLAIM_STATUS_CONFIG } from "@/lib/constants";
import { DonutChart } from "@/components/charts/donut-chart";
import { cn } from "@/lib/utils";

export const STATUS_COLORS: Record<ClaimStatus, string> = {
  submitted: "#38bdf8",
  under_verification: "#f59e0b",
  verified: "#818cf8",
  approved: "#34d399",
  paid: "#10b981",
  info_requested: "#fbbf24",
  rejected: "#fb7185",
};

export function ClaimsStatusDonut({
  statusCounts,
  className,
}: {
  statusCounts: Record<ClaimStatus, number>;
  className?: string;
}) {
  const entries = (Object.keys(CLAIM_STATUS_CONFIG) as ClaimStatus[])
    .map((status) => ({
      status,
      name: CLAIM_STATUS_CONFIG[status].label,
      value: statusCounts[status] ?? 0,
      color: STATUS_COLORS[status],
    }))
    .filter((entry) => entry.value > 0);

  const total = entries.reduce((sum, entry) => sum + entry.value, 0);

  return (
    <div className={cn("grid gap-6 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-center", className)}>
      <DonutChart data={entries} total={total} centerLabel="Claims" />
      <ul className="space-y-2.5">
        {entries.length === 0 && (
          <li className="text-sm text-muted-foreground">No claims to display yet.</li>
        )}
        {entries.map((entry) => (
          <li key={entry.status} className="flex items-center gap-3 text-sm">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="flex-1 text-muted-foreground">{entry.name}</span>
            <span className="font-medium text-foreground">{entry.value}</span>
            <span className="w-10 text-right text-xs text-muted-foreground">
              {total > 0 ? Math.round((entry.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
