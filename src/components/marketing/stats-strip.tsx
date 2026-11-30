"use client";

import { useSyncExternalStore } from "react";
import { BadgeCheck, Clock4, EyeOff, FileStack, Layers, WalletCards } from "lucide-react";
import { claimService, policyService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { useUIStore } from "@/store/ui";
import { AnimatedNumber } from "@/components/common/animated-number";
import { Skeleton } from "@/components/ui/skeleton";

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export function StatsStrip() {
  const claims = useAsync(() => claimService.stats(), []);
  const policies = useAsync(() => policyService.stats(), []);
  const publicAnalytics = useUIStore((state) => state.settings.publicAnalytics);
  const isClient = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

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
  const visible = isClient && publicAnalytics;

  return (
    <section id="stats" className="py-14">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-border glass-strong p-8 shadow-soft">
          {visible ? (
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
          ) : (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                <EyeOff className="h-4.5 w-4.5" />
              </span>
              <p className="font-display text-lg font-semibold text-foreground">Hidden by admin</p>
              <p className="text-sm text-muted-foreground">
                Public platform statistics are currently disabled.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
