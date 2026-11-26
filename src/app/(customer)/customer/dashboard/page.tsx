"use client";

import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  FilePlus2,
  FileStack,
  Timer,
  WalletCards,
} from "lucide-react";
import { claimService, policyService } from "@/services";
import { useSessionStore } from "@/store/session";
import { useAsync } from "@/hooks/useAsync";
import { formatRelativeTime } from "@/lib/format";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatGridSkeleton, ChartSkeleton, ListSkeleton } from "@/components/common/skeletons";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { ClaimsStatusDonut } from "@/components/claims/claims-status-donut";
import { ActivityFeed } from "@/components/claims/activity-feed";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function CustomerDashboardPage() {
  const { user } = useSessionStore();

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader title="Dashboard" description="Loading your workspace…" />
        <StatGridSkeleton />
      </div>
    );
  }

  return <DashboardContent customerId={user.id} name={user.name} />;
}

function DashboardContent({ customerId, name }: { customerId: string; name: string }) {
  const policies = useAsync(() => policyService.listByCustomer(customerId), [customerId]);
  const stats = useAsync(() => claimService.stats({ customerId }), [customerId]);
  const activity = useAsync(() => claimService.activity(6, customerId), [customerId]);

  const activePolicies = (policies.data ?? []).filter((p) => p.status === "active").length;

  const openClaims = stats.data
    ? stats.data.statusCounts.submitted +
      stats.data.statusCounts.under_verification +
      stats.data.statusCounts.verified +
      stats.data.statusCounts.info_requested
    : 0;

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Customer workspace"
        title={`Welcome back, ${name.split(" ")[0]}`}
        description="Track your policies, follow claim progress and stay ahead of anything that needs your attention."
        actions={
          <Button asChild variant="gradient">
            <Link href="/customer/claims/new">
              <FilePlus2 />
              Submit claim
            </Link>
          </Button>
        }
      />

      {policies.error && (
        <ErrorState
          title="Could not load policies"
          message={policies.error}
          onRetry={policies.refetch}
        />
      )}

      <StaggerContainer>
        {stats.loading || policies.loading ? (
          <StatGridSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <StatCard
                label="Active policies"
                value={activePolicies}
                icon={WalletCards}
                accent="primary"
                hint={`${policies.data?.length ?? 0} total`}
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Open claims"
                value={openClaims}
                icon={FileStack}
                accent="info"
                hint="In progress"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Total claimed"
                value={stats.data?.totalClaimed ?? 0}
                format="currency"
                icon={Timer}
                accent="warning"
                hint="Lifetime"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Total paid out"
                value={stats.data?.totalPaid ?? 0}
                format="currency"
                icon={Banknote}
                accent="success"
                hint="Settled"
              />
            </StaggerItem>
          </div>
        )}
      </StaggerContainer>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Claims by status</CardTitle>
            <CardDescription>Distribution of all claims you have filed.</CardDescription>
          </CardHeader>
          <CardContent>
            {stats.loading ? (
              <ChartSkeleton className="border-0 p-0 shadow-none" />
            ) : stats.error || !stats.data ? (
              <ErrorState
                title="Could not load claim statistics"
                message={stats.error ?? "No statistics are available yet."}
                onRetry={stats.refetch}
                className="border-0 bg-transparent px-0 py-6 shadow-none"
              />
            ) : (
              <ClaimsStatusDonut statusCounts={stats.data.statusCounts} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Latest updates on your claims.</CardDescription>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/customer/claims">
                View all
                <ArrowRight />
              </Link>
            </Button>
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
              <ActivityFeed claims={activity.data} hrefBase="/customer/claims" />
            ) : (
              <EmptyState
                icon={FileStack}
                title="No claims yet"
                description="Submit your first claim to see it tracked here."
                action={{ label: "Submit a claim", href: "/customer/claims/new" }}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-col items-start gap-4 bg-radial-glow p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="font-display text-base font-semibold text-foreground">
              Have an incident to report?
            </p>
            <p className="text-sm text-muted-foreground">
              Our four-step wizard captures the incident, evidence and signatures — usually in under
              five minutes.
            </p>
          </div>
          <Button asChild variant="gradient">
            <Link href="/customer/claims/new">
              Start a claim
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </Card>

      {stats.data && (
        <p className="text-center text-xs text-muted-foreground">
          Last synced {formatRelativeTime(new Date().toISOString())} · average settlement{" "}
          {stats.data.averageSettlementDays || "—"} days · approval rate {stats.data.approvalRate}%
        </p>
      )}
    </PageTransition>
  );
}
