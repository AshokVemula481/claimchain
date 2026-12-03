"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import { claimService } from "@/services";
import { isChainMode } from "@/lib/chain/config";
import { assignClaimOnChain, claimRegistryAddress } from "@/lib/chain/claimWrites";
import { useAsync } from "@/hooks/useAsync";
import { useSessionStore } from "@/store/session";
import { DetailSkeleton } from "@/components/common/skeletons";
import { ErrorState } from "@/components/common/error-state";
import { ClaimDetailsView } from "@/components/claims/claim-details-view";
import { VerificationPanel } from "@/components/claims/verification-panel";
import {
  SignTransactionModal,
  type SignWrite,
  type SignWriteResult,
} from "@/components/claims/sign-transaction-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function VerifierClaimDetailsPage() {
  const params = useParams<{ id: string }>();
  const { user, wallet } = useSessionStore();
  const claimAsync = useAsync(() => claimService.getById(params.id), [params.id]);
  const [assigning, setAssigning] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const chainMode = isChainMode();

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
  const canVerify =
    claim.status === "under_verification" && (!chainMode || claim.verifierId === user.id);

  const handleAssign = async () => {
    if (chainMode) {
      setSignOpen(true);
      return;
    }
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

  const handleChainAssign: SignWrite = async ({ onSubmitted }): Promise<SignWriteResult> => {
    const outcome = await assignClaimOnChain(claim.id, user.id, { onSubmitted });
    claimAsync.setData(outcome.claim);
    toast.success("Verification started", {
      description: `${claim.claimNumber} is assigned to you.`,
    });
    return { receipt: outcome.receipt };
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
      <SignTransactionModal
        open={signOpen}
        onOpenChange={setSignOpen}
        to={claimRegistryAddress()}
        valueEth={0}
        description={`Assign verification · ${claim.claimNumber}`}
        confirmLabel="Sign & assign to me"
        write={handleChainAssign}
      />
    </div>
  );
}
