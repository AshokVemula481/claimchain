"use client";

import { useState } from "react";
import type { Policy, PolicyStatus } from "@/types";
import { policyService, userService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { toast } from "sonner";
import { isChainMode } from "@/lib/chain/config";
import {
  policyRegistryAddress,
  policyStatusActionText,
  updatePolicyStatusOnChain,
} from "@/lib/chain/policyWrites";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { PolicyTable } from "@/components/policies/policy-table";
import { IssuePolicyDialog } from "@/components/policies/issue-policy-dialog";
import { SignTransactionModal, type SignWrite } from "@/components/claims/sign-transaction-modal";

export default function InsurerPoliciesPage() {
  const policiesAsync = useAsync(() => policyService.list(), []);
  const customersAsync = useAsync(() => userService.listByRole("customer"), []);
  const [pendingStatus, setPendingStatus] = useState<{
    policy: Policy;
    status: PolicyStatus;
  } | null>(null);
  const chainMode = isChainMode();

  const handleCreated = (policy: Policy) => {
    policiesAsync.setData([policy, ...(policiesAsync.data ?? [])]);
  };

  const handleStatusChange = async (policy: Policy, status: PolicyStatus) => {
    if (chainMode) {
      setPendingStatus({ policy, status });
      return;
    }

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

  const handleChainStatusWrite: SignWrite = async ({ onSubmitted }) => {
    if (!pendingStatus) throw new Error("No policy status change is ready.");
    const { policy, receipt } = await updatePolicyStatusOnChain(
      pendingStatus.policy.id,
      pendingStatus.status,
      { onSubmitted },
    );
    policiesAsync.setData(
      (policiesAsync.data ?? []).map((item) => (item.id === policy.id ? policy : item)),
    );
    toast.success("Policy updated", {
      description: `${policy.policyNumber} is now ${policy.status}.`,
    });
    return {
      receipt,
      committed: { href: "/insurer/policies", label: "Done" },
    };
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

      {chainMode && pendingStatus && (
        <SignTransactionModal
          open
          onOpenChange={(next) => {
            if (!next) setPendingStatus(null);
          }}
          to={policyRegistryAddress()}
          valueEth={0}
          description={`${policyStatusActionText(pendingStatus.status)} ${pendingStatus.policy.policyNumber}`}
          confirmLabel="Sign status change"
          write={handleChainStatusWrite}
        />
      )}
    </PageTransition>
  );
}
