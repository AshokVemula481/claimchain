"use client";

import { BadgeCheck, Clock4, FileStack, Layers, WalletCards } from "lucide-react";
import { claimService, policyService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { AnimatedNumber } from "@/components/common/animated-number";
import { Skeleton } from "@/components/ui/skeleton";

export function StatsStrip() {
  const claims = useAsync(() => claimService.stats(), []);
  const policies = useAsync(() => policyService.stats(), []);

  const stats = [
    {
      icon: FileStack,
      label: "Claims processed",
      value: claims.data?.total ?? 0,
      format: "number" as const,
    },
    {
      icon: BadgeCheck,
      label: "Value settled",
      value: claims.data?.totalPaid ?? 0,
      format: "currency" as const,
    },
    {
      icon: Clock4,
      label: "Avg. settlement",
      value: claims.data?.averageSettlementDays ?? 0,
      format: "days" as const,
    },
    {
      icon: WalletCards,
      label: "Active policies",
      value: policies.data?.active ?? 0,
      format: "number" as const,
    },
    {
      icon: Layers,
      label: "Approval rate",
      value: claims.data?.approvalRate ?? 0,
      format: "percent" as const,
    },
  ];

  const loading = claims.loading || policies.loading;

  return (
    <section id="stats" className="py-14">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-border glass-strong p-8 shadow-soft">
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
            {stats.map((stat) => (
              <div key={stat.label} className="text-center">
                <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <stat.icon className="h-4.5 w-4.5" />
                </span>
                <div className="mt-3 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {loading ? (
                    <Skeleton className="mx-auto h-8 w-20" />
                  ) : (
                    <AnimatedNumber
                      value={stat.value}
                      format={stat.format}
                      decimals={stat.format === "percent" ? 0 : undefined}
                    />
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
