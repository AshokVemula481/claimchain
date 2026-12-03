"use client";

import { useState } from "react";
import { Ban, CheckCircle2, CircleDollarSign, Gavel, Info, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Claim } from "@/types";
import { claimService, payoutService } from "@/services";
import { APP_CONFIG } from "@/lib/constants";
import { isChainMode } from "@/lib/chain/config";
import {
  claimRegistryAddress,
  decideClaimOnChain,
  requestInfoOnChain,
} from "@/lib/chain/claimWrites";
import { useSessionStore } from "@/store/session";
import { formatEth } from "@/lib/format";
import {
  SignTransactionModal,
  type SignWrite,
  type SignWriteResult,
} from "@/components/claims/sign-transaction-modal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

type Action = "approve" | "reject" | "request_info" | "settle";

export function InsurerDecisionPanel({
  claim,
  onUpdated,
}: {
  claim: Claim;
  onUpdated: (claim: Claim) => void;
}) {
  const { user, wallet } = useSessionStore();
  const [reason, setReason] = useState("");
  const [signOpen, setSignOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingAction, setPendingAction] = useState<Action>("approve");
  const [approvedAmount, setApprovedAmount] = useState(String(claim.amount));

  const walletAddress = wallet?.address ?? user?.walletAddress;
  const actor = { wallet: walletAddress ?? "", name: user?.name ?? "Insurer" };
  const chainMode = isChainMode();

  const canDecide = claim.status === "verified";
  const canSettle = claim.status === "approved" && !chainMode;

  const requireWallet = () => {
    if (walletAddress) return true;
    toast.error("Connect a wallet first", {
      description: "A connected insurer wallet is required to sign claim actions.",
    });
    return false;
  };

  const openSign = (action: Action) => {
    if (!requireWallet()) return;
    setPendingAction(action);
    setSignOpen(true);
  };

  const handleApprove = () => {
    if (reason.trim().length < 5) {
      toast.error("Add a short approval note");
      return;
    }
    if (chainMode) {
      const amount = Number(approvedAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        toast.error("Enter a valid approved amount");
        return;
      }
      if (amount > claim.amount) {
        toast.error("The approved amount cannot exceed the claimed amount");
        return;
      }
    }
    openSign("approve");
  };

  const withBusy = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error("Action failed", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
      throw error;
    } finally {
      setBusy(false);
    }
  };

  const handleReject = () => {
    if (reason.trim().length < 5) {
      toast.error("A rejection reason is required");
      return;
    }
    if (!requireWallet()) return;
    if (chainMode) {
      setPendingAction("reject");
      setSignOpen(true);
      return;
    }
    void withBusy(async () => {
      const updated = await claimService.decide(claim.id, "rejected", reason.trim(), actor);
      onUpdated(updated);
      toast.success("Claim rejected", { description: "The policyholder will be notified." });
    }).catch(() => undefined);
  };

  const handleRequestInfo = () => {
    if (reason.trim().length < 5) {
      toast.error("Describe what information is needed");
      return;
    }
    if (!requireWallet()) return;
    if (chainMode) {
      setPendingAction("request_info");
      setSignOpen(true);
      return;
    }
    void withBusy(async () => {
      const updated = await claimService.requestInfo(claim.id, reason.trim(), actor);
      onUpdated(updated);
      toast.success("Information requested", {
        description: "The claim is back with the policyholder.",
      });
    }).catch(() => undefined);
  };

  const handleCommitted = async (txHash: string) => {
    await withBusy(async () => {
      if (pendingAction === "approve") {
        const updated = await claimService.decide(
          claim.id,
          "approved",
          reason.trim(),
          actor,
          txHash,
        );
        onUpdated(updated);
        toast.success("Claim approved", { description: "A payout has been queued." });
      } else {
        const result = await payoutService.settleForClaim(claim.id, actor, txHash);
        onUpdated(result.claim);
        toast.success("Payout settled", { description: "Funds transferred to the policyholder." });
      }
    });
  };

  const handleChainWrite: SignWrite = async ({ onSubmitted }): Promise<SignWriteResult> => {
    if (pendingAction === "request_info") {
      const outcome = await requestInfoOnChain(claim.id, reason.trim(), { onSubmitted });
      onUpdated(outcome.claim);
      toast.success("Information requested", {
        description: "The claim is back with the policyholder.",
      });
      return { receipt: outcome.receipt };
    }

    const decision = pendingAction === "approve" ? "approved" : "rejected";
    const outcome = await decideClaimOnChain(
      claim.id,
      decision,
      reason.trim(),
      Number(approvedAmount),
      { onSubmitted },
    );
    onUpdated(outcome.claim);
    toast.success(decision === "approved" ? "Claim approved" : "Claim rejected", {
      description:
        decision === "approved"
          ? "The approved amount is now recorded on-chain."
          : "The policyholder will be notified.",
    });
    return { receipt: outcome.receipt };
  };

  const chainDescription =
    pendingAction === "approve"
      ? `Approve ${claim.claimNumber}`
      : pendingAction === "reject"
        ? `Reject ${claim.claimNumber}`
        : pendingAction === "request_info"
          ? `Request information · ${claim.claimNumber}`
          : `Settle ${claim.claimNumber}`;

  const chainConfirmLabel =
    pendingAction === "approve"
      ? "Sign approval"
      : pendingAction === "reject"
        ? "Sign rejection"
        : pendingAction === "request_info"
          ? "Sign information request"
          : "Sign settlement";

  const signatureModal = (
    <SignTransactionModal
      open={signOpen}
      onOpenChange={setSignOpen}
      to={chainMode ? claimRegistryAddress() : APP_CONFIG.contractAddress}
      valueEth={chainMode ? 0 : pendingAction === "settle" ? 0.0012 : 0.0006}
      description={chainMode ? chainDescription : pendingAction === "approve" ? `Approve ${claim.claimNumber}` : `Settle ${claim.claimNumber}`}
      confirmLabel={chainMode ? chainConfirmLabel : pendingAction === "approve" ? "Sign approval" : "Sign settlement"}
      onCommitted={chainMode ? undefined : handleCommitted}
      write={chainMode ? handleChainWrite : undefined}
    />
  );

  return (
    <>
      {!canDecide && !canSettle ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gavel className="h-4 w-4 text-muted-foreground" />
              Underwriting decision
            </CardTitle>
            <CardDescription>No action is currently required for this claim.</CardDescription>
          </CardHeader>
          <CardContent>
            <p className="rounded-xl bg-secondary/40 p-3 text-sm text-muted-foreground">
              {claim.status === "info_requested"
                ? "Awaiting additional information from the policyholder."
                : claim.status === "rejected"
                  ? "This claim has been rejected."
                  : claim.status === "submitted" || claim.status === "under_verification"
                    ? "Waiting for the verifier's signed report."
                    : claim.status === "approved" && chainMode
                      ? "This claim has been approved. Payout settlement is not enabled yet."
                      : "This claim has been settled and closed."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {canSettle ? (
                <CircleDollarSign className="h-4 w-4 text-success" />
              ) : (
                <Gavel className="h-4 w-4 text-muted-foreground" />
              )}
              {canSettle ? "Settle payout" : "Underwriting decision"}
            </CardTitle>
            <CardDescription>
              {canSettle
                ? "The claim is approved. Sign to release the settlement on-chain."
                : "Review the verifier report and decide how to proceed."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canDecide && chainMode && (
              <div className="space-y-2">
                <Label htmlFor="approved-amount" className="text-sm">
                  Approved amount (USD)
                </Label>
                <Input
                  id="approved-amount"
                  type="number"
                  min={0}
                  step="0.01"
                  value={approvedAmount}
                  onChange={(e) => setApprovedAmount(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Claimed amount {claim.amount.toLocaleString("en-US", { style: "currency", currency: "USD" })}
                </p>
              </div>
            )}

            {canDecide && (
              <div className="space-y-2">
                <Label htmlFor="decision-reason" className="text-sm">
                  Decision note
                </Label>
                <Textarea
                  id="decision-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Record the rationale for your decision (kept on the audit trail)."
                />
              </div>
            )}

            {canDecide ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  variant="success"
                  className="flex-1"
                  onClick={handleApprove}
                  disabled={busy}
                >
                  <CheckCircle2 />
                  Approve claim
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={handleRequestInfo}
                  disabled={busy}
                >
                  <Info />
                  Request info
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  onClick={handleReject}
                  disabled={busy}
                >
                  <Ban />
                  Reject
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-muted-foreground">
                  Settlement will be signed by{" "}
                  {wallet?.address ? `${wallet.address.slice(0, 8)}…` : "the insurer wallet"} ·{" "}
                  {formatEth(0.0012)}
                </p>
                <Button variant="gradient" onClick={() => openSign("settle")} disabled={busy}>
                  {busy ? <Loader2 className="animate-spin" /> : <CircleDollarSign />}
                  Sign &amp; settle payout
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      {signatureModal}
    </>
  );
}
