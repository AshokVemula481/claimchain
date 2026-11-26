"use client";

import Link from "next/link";
import { ArrowRight, Clock, Gauge, ShieldAlert, ShieldCheck } from "lucide-react";
import { claimService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { useUIStore } from "@/store/ui";
import { formatRelativeTime } from "@/lib/format";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatGridSkeleton, TableSkeleton, ListSkeleton } from "@/components/common/skeletons";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { ClaimTable } from "@/components/claims/claim-table";
import { ActivityFeed } from "@/components/claims/activity-feed";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function VerifierDashboardPage() {
  const queue = useAsync(() => claimService.verificationQueue(), []);
  const stats = useAsync(() => claimService.stats(), []);
  const activity = useAsync(() => claimService.activity(6), []);
  const highThreshold = useUIStore((state) => state.settings.fraudHighThreshold);

  const pending = queue.data ?? [];
  const highRisk = pending.filter((claim) => claim.fraudScore >= highThreshold).length;
  const oldest = pending[0];

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Verifier workspace"
        title="Verification desk"
        description="Review evidence, run checks and anchor verification reports on-chain."
        actions={
          <Button asChild variant="gradient">
            <Link href="/verifier/queue">
              Open queue
              <ArrowRight />
            </Link>
          </Button>
        }
      />

      {(stats.error || queue.error) && (
        <ErrorState
          title="Could not load dashboard metrics"
          message={stats.error ?? queue.error ?? undefined}
          onRetry={() => {
            if (stats.error) stats.refetch();
            if (queue.error) queue.refetch();
          }}
        />
      )}

      <StaggerContainer>
        {queue.loading || stats.loading ? (
          <StatGridSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <StatCard
                label="Awaiting verification"
                value={pending.length}
                icon={ShieldCheck}
                accent="primary"
                hint="Active queue"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="High risk flags"
                value={highRisk}
                icon={ShieldAlert}
                accent="danger"
                hint={`Fraud score ≥ ${highThreshold}`}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Verified (all time)"
                value={stats.data?.statusCounts.verified ?? 0}
                icon={Gauge}
                accent="success"
                hint="Reports submitted"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Avg. fraud score"
                value={stats.data?.averageFraudScore ?? 0}
                format="percent"
                icon={Clock}
                accent="info"
                hint="Across all claims"
              />
            </StaggerItem>
          </div>
        )}
      </StaggerContainer>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Verification queue</CardTitle>
              <CardDescription>
                {oldest
                  ? `Oldest item waiting since ${formatRelativeTime(oldest.submittedAt)}.`
                  : "Nothing is waiting for review right now."}
              </CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/verifier/queue">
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
                title="Could not load the queue"
                message={queue.error}
                onRetry={queue.refetch}
                className="border-0 bg-transparent px-0 py-6 shadow-none"
              />
            ) : pending.length === 0 ? (
              <EmptyState
                icon={ShieldCheck}
                title="Queue is clear"
                description="New claims will appear here as policyholders submit them."
              />
            ) : (
              <ClaimTable claims={pending.slice(0, 6)} hrefBase="/verifier/claims" />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>Latest claim state changes.</CardDescription>
          </CardHeader>
          <CardContent>
            {activity.loading ? (
              <ListSkeleton rows={5} />
            ) : activity.error ? (
              <ErrorState
                title="Could not load activity"
                message={activity.error}
                onRetry={activity.refetch}
                className="border-0 bg-transparent px-0 py-6 shadow-none"
              />
            ) : activity.data && activity.data.length > 0 ? (
              <ActivityFeed claims={activity.data} hrefBase="/verifier/claims" />
            ) : (
              <p className="text-sm text-muted-foreground">No recent activity.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </PageTransition>
  );
}
