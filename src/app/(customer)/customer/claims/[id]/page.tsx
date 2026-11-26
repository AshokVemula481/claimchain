"use client";

import { useParams } from "next/navigation";
import { claimService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { DetailSkeleton } from "@/components/common/skeletons";
import { ErrorState } from "@/components/common/error-state";
import { ClaimDetailsView } from "@/components/claims/claim-details-view";

export default function CustomerClaimDetailsPage() {
  const params = useParams<{ id: string }>();
  const claim = useAsync(() => claimService.getById(params.id), [params.id]);

  if (claim.loading) return <DetailSkeleton />;
  if (claim.error || !claim.data) {
    return (
      <ErrorState
        title="Claim not found"
        message={claim.error ?? "We couldn't find this claim."}
        onRetry={claim.refetch}
      />
    );
  }

  return (
    <ClaimDetailsView
      claim={claim.data}
      role="customer"
      backHref="/customer/claims"
      backLabel="Back to my claims"
    />
  );
}
