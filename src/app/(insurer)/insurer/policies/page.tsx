"use client";

import type { Policy, PolicyStatus } from "@/types";
import { policyService, userService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { toast } from "sonner";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { PolicyTable } from "@/components/policies/policy-table";
import { IssuePolicyDialog } from "@/components/policies/issue-policy-dialog";

export default function InsurerPoliciesPage() {
  const policiesAsync = useAsync(() => policyService.list(), []);
  const customersAsync = useAsync(() => userService.listByRole("customer"), []);

  const handleCreated = (policy: Policy) => {
    policiesAsync.setData([policy, ...(policiesAsync.data ?? [])]);
  };

  const handleStatusChange = async (policy: Policy, status: PolicyStatus) => {
    try {
      const updated = await policyService.updateStatus(policy.id, status);
      policiesAsync.setData(
        (policiesAsync.data ?? []).map((p) => (p.id === policy.id ? updated : p)),
      );
      toast.success("Policy updated", { description: `${policy.policyNumber} is now ${status}.` });
    } catch (error) {
      toast.error("Could not update policy", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Portfolio"
        title="Policies"
        description="Issue new cover and manage the status of every policy in the book."
        actions={
          customersAsync.data && customersAsync.data.length > 0 ? (
            <IssuePolicyDialog customers={customersAsync.data} onCreated={handleCreated} />
          ) : undefined
        }
      />
      <PolicyTable
        policies={policiesAsync.data ?? []}
        loading={policiesAsync.loading}
        error={policiesAsync.error}
        onRetry={policiesAsync.refetch}
        onStatusChange={handleStatusChange}
      />
    </PageTransition>
  );
}
