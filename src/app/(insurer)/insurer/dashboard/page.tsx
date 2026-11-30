"use client";

import Link from "next/link";
import { ArrowRight, Banknote, Gauge, ScrollText, WalletCards } from "lucide-react";
import { claimService, payoutService, policyService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { formatCurrency, formatRelativeTime } from "@/lib/format";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import {
  StatGridSkeleton,
  ChartSkeleton,
  TableSkeleton,
  ListSkeleton,
} from "@/components/common/skeletons";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { ClaimTable } from "@/components/claims/claim-table";
import { ClaimsStatusDonut } from "@/components/claims/claims-status-donut";
import { VolumeBarChart } from "@/components/charts/volume-bar-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function InsurerDashboardPage() {
  const claims = useAsync(() => claimService.stats(), []);
  const policies = useAsync(() => policyService.stats(), []);
  const payouts = useAsync(() => payoutService.stats(), []);
  const volume = useAsync(() => claimService.monthlyVolume(8), []);
  const queue = useAsync(() => claimService.insurerQueue(), []);

  const pending = queue.data ?? [];

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Insurer workspace"
        title="Underwriting & claims control"
        description="Monitor portfolio performance, decide on verified claims and settle payouts."
        actions={
          <Button asChild variant="gradient">
            <Link href="/insurer/claims">
              Review claims
              <ArrowRight />
            </Link>
          </Button>
        }
      />

      {(claims.error || policies.error || payouts.error || queue.error) && (
        <ErrorState
          title="Could not load dashboard metrics"
          message={claims.error ?? policies.error ?? payouts.error ?? queue.error ?? undefined}
          onRetry={() => {
            if (claims.error) claims.refetch();
            if (policies.error) policies.refetch();
            if (payouts.error) payouts.refetch();
            if (queue.error) queue.refetch();
          }}
        />
      )}

      <StaggerContainer>
        {claims.loading || policies.loading || payouts.loading || queue.loading ? (
          <StatGridSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <StatCard
                label="Awaiting decision"
                value={pending.length}
                icon={ScrollText}
                accent="warning"
                hint="Verified or in review"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Approval rate"
                value={claims.data?.approvalRate ?? 0}
                format="percent"
                icon={Gauge}
                accent="success"
                hint="Lifetime"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Active policies"
                value={policies.data?.active ?? 0}
                icon={WalletCards}
                accent="primary"
                hint={`${policies.data?.total ?? 0} total`}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Total paid out"
                value={payouts.data?.totalPaid ?? 0}
                format="currency"
                icon={Banknote}
                accent="info"
                hint={`${payouts.data?.pending ?? 0} pending`}
              />
            </StaggerItem>
          </div>
        )}
      </StaggerContainer>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Claims vs. settlements</CardTitle>
            <CardDescription>
              Monthly claimed value against value actually paid out.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {volume.loading ? (
              <ChartSkeleton className="border-0 p-0 shadow-none" />
            ) : (
              <VolumeBarChart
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
            <CardDescription>Book-wide distribution.</CardDescription>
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
              <CardTitle>Awaiting decision</CardTitle>
              <CardDescription>Verified claims ready for an underwriting decision.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/insurer/claims">
                View all
                <ArrowRight />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {queue.loading ? (
              <TableSkeleton rows={4} />
            ) : queue.error ? (
              <ErrorState
                title="Could not load the review queue"
                message={queue.error}
                onRetry={queue.refetch}
                className="border-0 bg-transparent px-0 py-6 shadow-none"
              />
            ) : pending.length === 0 ? (
              <EmptyState
                icon={ScrollText}
                title="Nothing to decide"
                description="Claims appear here once a verifier submits a report."
              />
            ) : (
              <ClaimTable claims={pending.slice(0, 6)} hrefBase="/insurer/claims" showCustomer />
            )}
          </CardContent>
        </Card>

        <RecentPayouts />
      </div>
    </PageTransition>
  );
}

function RecentPayouts() {
  const payouts = useAsync(() => payoutService.list(), []);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Recent payouts</CardTitle>
          <CardDescription>Settlement queue activity.</CardDescription>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href="/insurer/payouts">
            All
            <ArrowRight />
          </Link>
        </Button>
      </CardHeader>
      <CardContent>
        {payouts.loading ? (
          <ListSkeleton rows={4} />
        ) : payouts.data && payouts.data.length > 0 ? (
          <ul className="space-y-1">
            {payouts.data.slice(0, 6).map((payout) => (
              <li
                key={payout.id}
                className="flex items-center gap-3 rounded-xl p-3 hover:bg-secondary/50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-secondary font-mono text-[10px] font-semibold text-muted-foreground">
                  {payout.currency}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-mono text-xs text-foreground">{payout.claimNumber}</p>
                  <p className="truncate text-xs text-muted-foreground">{payout.customerName}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-foreground">
                    {formatCurrency(payout.amount, payout.currency)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatRelativeTime(payout.paidAt ?? payout.createdAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No payouts recorded yet.</p>
        )}
      </CardContent>
    </Card>
  );
}
