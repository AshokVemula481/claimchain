"use client";

import { FilePlus2 } from "lucide-react";
import { policyService } from "@/services";
import { useSessionStore } from "@/store/session";
import { useAsync } from "@/hooks/useAsync";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { DetailSkeleton } from "@/components/common/skeletons";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { ClaimWizard } from "@/components/claims/claim-wizard";

export default function SubmitClaimPage() {
  const { user } = useSessionStore();
  const policies = useAsync(
    () => (user ? policyService.listByCustomer(user.id) : Promise.resolve([])),
    [user?.id],
  );

  if (!user || policies.loading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Submit a claim" />
        <DetailSkeleton />
      </div>
    );
  }

  if (policies.error) {
    return <ErrorState message={policies.error} onRetry={policies.refetch} />;
  }

  const activePolicies = (policies.data ?? []).filter((p) => p.status !== "expired");

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="New claim"
        title="Submit a claim"
        description="Four guided steps to file your claim and anchor it on-chain."
      />
      {activePolicies.length === 0 ? (
        <EmptyState
          icon={FilePlus2}
          title="No eligible policies"
          description="You need an active policy before you can submit a claim."
        />
      ) : (
        <ClaimWizard policies={activePolicies} />
      )}
    </PageTransition>
  );
}
