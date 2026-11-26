"use client";

import Link from "next/link";
import { ArrowRight, Blocks, ScrollText, Users, WalletCards } from "lucide-react";
import { auditService, claimService, policyService, userService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { formatCurrency, formatRelativeTime, truncateHash } from "@/lib/format";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatGridSkeleton, ChartSkeleton, ListSkeleton } from "@/components/common/skeletons";
import { ErrorState } from "@/components/common/error-state";
import { ClaimsStatusDonut } from "@/components/claims/claims-status-donut";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendAreaChart } from "@/components/charts/trend-area-chart";

export default function AdminDashboardPage() {
  const audit = useAsync(() => auditService.stats(), []);
  const users = useAsync(() => userService.stats(), []);
  const claims = useAsync(() => claimService.stats(), []);
  const policies = useAsync(() => policyService.stats(), []);
  const volume = useAsync(() => claimService.monthlyVolume(8), []);
  const events = useAsync(() => auditService.list(), []);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Admin & audit"
        title="System overview"
        description="Network-wide activity, platform health and the immutable on-chain audit trail."
        actions={
          <Button asChild variant="gradient">
            <Link href="/admin/audit">
              Open explorer
              <ArrowRight />
            </Link>
          </Button>
        }
      />

      {(claims.error || audit.error || users.error || policies.error) && (
        <ErrorState
          title="Could not load dashboard metrics"
          message={claims.error ?? audit.error ?? users.error ?? policies.error ?? undefined}
          onRetry={() => {
            if (claims.error) claims.refetch();
            if (audit.error) audit.refetch();
            if (users.error) users.refetch();
            if (policies.error) policies.refetch();
          }}
        />
      )}

      <StaggerContainer>
        {audit.loading || users.loading || claims.loading || policies.loading ? (
          <StatGridSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <StatCard
                label="Registered users"
                value={users.data?.total ?? 0}
                icon={Users}
                accent="primary"
                hint={`${users.data?.active ?? 0} active`}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Active policies"
                value={policies.data?.active ?? 0}
                icon={WalletCards}
                accent="success"
                hint={`${policies.data?.total ?? 0} total`}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Claims on record"
                value={claims.data?.total ?? 0}
                icon={ScrollText}
                accent="info"
                hint={`${claims.data?.approvalRate ?? 0}% approval`}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="On-chain events"
                value={audit.data?.totalEvents ?? 0}
                icon={Blocks}
                accent="warning"
                hint={`Block #${(audit.data?.latestBlock ?? 0).toLocaleString()}`}
              />
            </StaggerItem>
          </div>
        )}
      </StaggerContainer>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Platform claims volume</CardTitle>
            <CardDescription>Total value claimed against settled value, by month.</CardDescription>
          </CardHeader>
          <CardContent>
            {volume.loading ? (
              <ChartSkeleton className="border-0 p-0 shadow-none" />
            ) : (
              <TrendAreaChart
                data={volume.data ?? []}
                currency="USD"
                series={[
                  { dataKey: "claimed", name: "Claimed", color: "#6366f1" },
                  { dataKey: "paid", name: "Paid", color: "#10b981" },
                ]}
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Claims by status</CardTitle>
            <CardDescription>Across the whole platform.</CardDescription>
          </CardHeader>
          <CardContent>
            {claims.loading ? (
              <ListSkeleton rows={4} />
            ) : claims.error || !claims.data ? (
              <ErrorState
                title="Could not load claim statistics"
                message={claims.error ?? "No statistics are available yet."}
                onRetry={claims.refetch}
                className="border-0 bg-transparent px-0 py-6 shadow-none"
              />
            ) : (
              <ClaimsStatusDonut statusCounts={claims.data.statusCounts} />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Latest on-chain events</CardTitle>
              <CardDescription>The most recent state transitions.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/admin/audit">
                View all
                <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {events.loading ? (
              <ListSkeleton rows={5} />
            ) : events.error ? (
              <ErrorState
                title="Could not load audit events"
                message={events.error}
                onRetry={events.refetch}
                className="border-0 bg-transparent px-0 py-6 shadow-none"
              />
            ) : (events.data ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No events recorded yet.</p>
            ) : (
              <ul className="space-y-1">
                {(events.data ?? []).slice(0, 6).map((event) => (
                  <li
                    key={event.id}
                    className="flex items-center gap-3 rounded-xl p-3 hover:bg-secondary/50"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Blocks className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {event.eventName}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {truncateHash(event.txHash, 8, 6)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {event.actorName} · block #{event.blockNumber.toLocaleString()}
                      </p>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      {formatRelativeTime(event.timestamp)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Users by role</CardTitle>
            <CardDescription>Platform composition.</CardDescription>
          </CardHeader>
          <CardContent>
            {users.loading ? (
              <ListSkeleton rows={4} />
            ) : (
              <ul className="space-y-3">
                {(
                  [
                    ["customer", "Customers"],
                    ["verifier", "Verifiers"],
                    ["insurer", "Insurers"],
                    ["admin", "Admins"],
                  ] as const
                ).map(([role, label]) => {
                  const count = users.data?.byRole[role] ?? 0;
                  const total = users.data?.total || 1;
                  return (
                    <li key={role} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">{label}</span>
                        <span className="font-medium text-foreground">{count}</span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${Math.round((count / total) * 100)}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
                <li className="flex items-center justify-between border-t border-border pt-3 text-sm">
                  <span className="text-muted-foreground">Total coverage</span>
                  <span className="font-medium text-foreground">
                    {formatCurrency(policies.data?.totalCoverage ?? 0, "USD", { compact: true })}
                  </span>
                </li>
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
