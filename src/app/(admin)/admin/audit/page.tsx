"use client";

import { Blocks, CircleCheck, Clock, Users } from "lucide-react";
import { auditService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatGridSkeleton } from "@/components/common/skeletons";
import { AuditTable } from "@/components/admin/audit-table";

export default function AdminAuditPage() {
  const events = useAsync(() => auditService.list(), []);
  const stats = useAsync(() => auditService.stats(), []);
  const eventNames = useAsync(() => auditService.eventNames(), []);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Explorer"
        title="Audit trail"
        description="Every state transition is emitted as an on-chain event — cryptographically verifiable and immutable."
      />

      <StaggerContainer>
        {stats.loading ? (
          <StatGridSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <StatCard
                label="Total events"
                value={stats.data?.totalEvents ?? 0}
                icon={Blocks}
                accent="primary"
                hint="All time"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Confirmed"
                value={stats.data?.confirmed ?? 0}
                icon={CircleCheck}
                accent="success"
                hint="Finalised on-chain"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Pending"
                value={stats.data?.pending ?? 0}
                icon={Clock}
                accent="warning"
                hint="Awaiting confirmation"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Unique actors"
                value={stats.data?.uniqueActors ?? 0}
                icon={Users}
                accent="info"
                hint={`Latest block #${(stats.data?.latestBlock ?? 0).toLocaleString()}`}
              />
            </StaggerItem>
          </div>
        )}
      </StaggerContainer>

      <AuditTable
        events={events.data ?? []}
        eventNames={eventNames.data ?? []}
        loading={events.loading}
        error={events.error}
        onRetry={events.refetch}
      />
    </PageTransition>
  );
}
