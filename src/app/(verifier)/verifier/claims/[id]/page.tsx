"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { claimService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { useSessionStore } from "@/store/session";
import { DetailSkeleton } from "@/components/common/skeletons";
import { ErrorState } from "@/components/common/error-state";
import { ClaimDetailsView } from "@/components/claims/claim-details-view";
import { VerificationPanel } from "@/components/claims/verification-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function VerifierClaimDetailsPage() {
  const params = useParams<{ id: string }>();
  const { user, wallet } = useSessionStore();
  const claimAsync = useAsync(() => claimService.getById(params.id), [params.id]);
  const [assigning, setAssigning] = useState(false);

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

  const canAssign = claim.status === "submitted";
  const canVerify = claim.status === "under_verification";

  const handleAssign = async () => {
    setAssigning(true);
    try {
      const updated = await claimService.assign(claim.id, {
        wallet: wallet?.address ?? user.walletAddress,
        name: user.name,
      });
      claimAsync.setData(updated);
      toast.success("Verification started", {
        description: `${claim.claimNumber} is assigned to you.`,
      });
    } catch (error) {
      toast.error("Could not start verification", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      {canAssign && (
        <Card>
          <CardHeader>
            <CardTitle>Start verification</CardTitle>
            <CardDescription>
              Accept this claim into your queue before running the evidence checklist.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="gradient" onClick={handleAssign} disabled={assigning}>
              {assigning ? <Loader2 className="animate-spin" /> : <PlayCircle />}
              Assign to me
            </Button>
          </CardContent>
        </Card>
      )}
      {canVerify && <VerificationPanel claim={claim} onVerified={claimAsync.setData} />}
      <ClaimDetailsView
        claim={claim}
        role="verifier"
        backHref="/verifier/queue"
        backLabel="Back to queue"
      />
    </div>
  );
}
