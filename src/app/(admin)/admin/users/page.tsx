"use client";

import { ShieldCheck, UserCheck, Users } from "lucide-react";
import { toast } from "sonner";
import type { Role, User } from "@/types";
import { userService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { ROLE_CONFIG } from "@/lib/constants";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatGridSkeleton } from "@/components/common/skeletons";
import { UserTable } from "@/components/admin/user-table";

export default function AdminUsersPage() {
  const usersAsync = useAsync(() => userService.list(), []);
  const stats = useAsync(() => userService.stats(), []);

  const handleRoleChange = async (user: User, role: Role) => {
    try {
      const updated = await userService.updateRole(user.id, role);
      usersAsync.setData((usersAsync.data ?? []).map((u) => (u.id === user.id ? updated : u)));
      toast.success("Role updated", {
        description: `${user.name} is now a ${ROLE_CONFIG[role].label}.`,
      });
      void stats.refetch();
    } catch (error) {
      toast.error("Could not update role", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    }
  };

  const handleStatusToggle = async (user: User) => {
    const next = user.status === "active" ? "suspended" : "active";
    try {
      const updated = await userService.setStatus(user.id, next);
      usersAsync.setData((usersAsync.data ?? []).map((u) => (u.id === user.id ? updated : u)));
      toast.success(next === "active" ? "Account reactivated" : "Account suspended", {
        description: user.name,
      });
      void stats.refetch();
    } catch (error) {
      toast.error("Could not update account", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Access control"
        title="Users & roles"
        description="Manage accounts, assign roles and control access to the platform."
      />

      <StaggerContainer>
        {stats.loading ? (
          <StatGridSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <StatCard
                label="Total users"
                value={stats.data?.total ?? 0}
                icon={Users}
                accent="primary"
                hint="All roles"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Active accounts"
                value={stats.data?.active ?? 0}
                icon={UserCheck}
                accent="success"
                hint="Enabled access"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Verifiers"
                value={stats.data?.byRole.verifier ?? 0}
                icon={ShieldCheck}
                accent="warning"
                hint="Evidence reviewers"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Insurers & admins"
                value={(stats.data?.byRole.insurer ?? 0) + (stats.data?.byRole.admin ?? 0)}
                icon={ShieldCheck}
                accent="info"
                hint="Operators"
              />
            </StaggerItem>
          </div>
        )}
      </StaggerContainer>

      <UserTable
        users={usersAsync.data ?? []}
        loading={usersAsync.loading}
        error={usersAsync.error}
        onRetry={usersAsync.refetch}
        onRoleChange={handleRoleChange}
        onStatusToggle={handleStatusToggle}
      />
    </PageTransition>
  );
}
