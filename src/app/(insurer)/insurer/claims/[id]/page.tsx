"use client";

import { useParams } from "next/navigation";
import { claimService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { useSessionStore } from "@/store/session";
import { DetailSkeleton } from "@/components/common/skeletons";
import { ErrorState } from "@/components/common/error-state";
import { ClaimDetailsView } from "@/components/claims/claim-details-view";
import { InsurerDecisionPanel } from "@/components/claims/insurer-decision-panel";

export default function InsurerClaimDetailsPage() {
  const params = useParams<{ id: string }>();
  const { user } = useSessionStore();
  const claimAsync = useAsync(() => claimService.getById(params.id), [params.id]);

  const claim = claimAsync.data;

  if (!user || claimAsync.loading) return <DetailSkeleton />;
  if (claimAsync.error || !claim) {
    return (
      <ErrorState
        title="Claim not found"
        message={claimAsync.error ?? "We couldn't find this claim."}
        onRetry={claimAsync.refetch}
      />
    );
  }

  return (
    <div className="space-y-6">
      <InsurerDecisionPanel claim={claim} onUpdated={claimAsync.setData} />
      <ClaimDetailsView
        claim={claim}
        role="insurer"
        backHref="/insurer/claims"
        backLabel="Back to claim review"
      />
    </div>
  );
}
