"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Info,
  Loader2,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { Claim, VerifierChecklistItem } from "@/types";
import { claimService } from "@/services";
import { APP_CONFIG, VERIFIER_CHECKLIST_TEMPLATE } from "@/lib/constants";
import { isChainMode } from "@/lib/chain/config";
import {
  claimRegistryAddress,
  markDocumentVerifiedOnChain,
  verifyClaimOnChain,
} from "@/lib/chain/claimWrites";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import { formatEth, truncateHash } from "@/lib/format";
import {
  SignTransactionModal,
  type SignWrite,
  type SignWriteResult,
} from "@/components/claims/sign-transaction-modal";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Recommendation = "approve" | "needs_info" | "reject";

const RECOMMENDATIONS: {
  value: Recommendation;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}[] = [
  { value: "approve", label: "Recommend approval", icon: ThumbsUp, tone: "success" },
  { value: "needs_info", label: "Request more info", icon: Info, tone: "warning" },
  { value: "reject", label: "Flag for insurer", icon: ThumbsDown, tone: "danger" },
];

export function VerificationPanel({
  claim,
  onVerified,
}: {
  claim: Claim;
  onVerified: (claim: Claim) => void;
}) {
  const { user, wallet } = useSessionStore();
  const defaultConfidence = useUIStore((state) => state.settings.defaultVerifierConfidence);
  const strictDocuments = useUIStore((state) => state.settings.strictDocumentVerification);
  const [passed, setPassed] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(VERIFIER_CHECKLIST_TEMPLATE.map((item) => [item.id, true])),
  );
  const [verifiedDocs, setVerifiedDocs] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(claim.documents.map((doc) => [doc.id, doc.verifiedOnChain])),
  );
  const [recommendation, setRecommendation] = useState<Recommendation>("approve");
  const [comments, setComments] = useState("");
  const [confidence, setConfidence] = useState(defaultConfidence);
  const [signOpen, setSignOpen] = useState(false);
  const chainMode = isChainMode();

  const checklist: VerifierChecklistItem[] = useMemo(
    () =>
      VERIFIER_CHECKLIST_TEMPLATE.map((item) => ({
        id: item.id,
        label: item.label,
        passed: passed[item.id] ?? false,
      })),
    [passed],
  );

  const passedCount = checklist.filter((item) => item.passed).length;
  const verifiedDocCount = claim.documents.filter((doc) => verifiedDocs[doc.id]).length;

  const handleDocumentToggle = (documentId: string, checked: boolean) => {
    setVerifiedDocs((prev) => ({ ...prev, [documentId]: checked }));
    const update = chainMode
      ? markDocumentVerifiedOnChain(claim.id, documentId, checked).then(onVerified)
      : claimService.markDocumentVerified(claim.id, documentId, checked);
    void update.catch(() => {
      setVerifiedDocs((prev) => ({ ...prev, [documentId]: !checked }));
      toast.error("Could not update document verification");
    });
  };

  const handleSubmit = () => {
    if (strictDocuments && verifiedDocCount !== claim.documents.length) {
      toast.error("Mark every document as verified before submitting");
      return;
    }
    if (recommendation !== "approve" && comments.trim().length < 5) {
      toast.error("Add a short explanation for your recommendation");
      return;
    }
    if (recommendation === "approve" && comments.trim().length < 5) {
      toast.error("Add a brief verification note");
      return;
    }
    setSignOpen(true);
  };

  const handleCommitted = async (txHash: string) => {
    if (!user) throw new Error("No active session");
    const updated = await claimService.verify(
      claim.id,
      {
        checklist,
        recommendation,
        comments: comments.trim(),
        confidence,
        verifierId: user.id,
        verifierName: user.name,
        verifierWallet: wallet?.address ?? user.walletAddress,
      },
      txHash,
    );
    onVerified(updated);
    toast.success("Verification anchored on-chain", {
      description:
        recommendation === "approve"
          ? "Your report has been submitted to the insurer."
          : "Your finding has been flagged for the insurer's final decision.",
    });
  };

  const handleChainWrite: SignWrite = async ({ onSubmitted }): Promise<SignWriteResult> => {
    if (!user) throw new Error("No active session");
    const outcome = await verifyClaimOnChain(
      claim.id,
      {
        checklist,
        recommendation,
        comments: comments.trim(),
        confidence,
        verifierId: user.id,
        verifierName: user.name,
        verifierWallet: wallet?.address ?? user.walletAddress,
      },
      { onSubmitted },
    );
    onVerified(outcome.claim);
    toast.success(
      recommendation === "needs_info" ? "Information request sent" : "Verification anchored on-chain",
      {
        description:
          recommendation === "needs_info"
            ? "The claimant has been asked for more evidence."
            : recommendation === "approve"
              ? "Your report has been submitted to the insurer."
              : "Your finding has been submitted to the insurer for final review.",
      },
    );
    return { receipt: outcome.receipt };
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ClipboardList className="h-4 w-4 text-muted-foreground" />
          Verification report
        </CardTitle>
        <CardDescription>
          Work through the checklist and submit a signed recommendation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <div className="mb-3 flex items-center justify-between">
            <Label className="text-sm">Evidence checklist</Label>
            <span
              className={cn(
                "text-xs font-medium",
                passedCount === checklist.length ? "text-success" : "text-muted-foreground",
              )}
            >
              {passedCount}/{checklist.length} passed
            </span>
          </div>
          <ul className="space-y-1">
            {VERIFIER_CHECKLIST_TEMPLATE.map((item) => {
              const isPassed = passed[item.id] ?? false;
              return (
                <li key={item.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 transition-colors hover:border-border hover:bg-secondary/40">
                    <Checkbox
                      checked={isPassed}
                      onCheckedChange={(value) =>
                        setPassed((prev) => ({ ...prev, [item.id]: value === true }))
                      }
                    />
                    <span className="flex-1 text-sm text-foreground">{item.label}</span>
                    <span
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-full",
                        isPassed
                          ? "bg-success/15 text-success"
                          : "bg-destructive/15 text-destructive",
                      )}
                    >
                      {isPassed ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </div>

        {strictDocuments && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <Label className="text-sm">Document verification</Label>
              <span
                className={cn(
                  "text-xs font-medium",
                  verifiedDocCount === claim.documents.length
                    ? "text-success"
                    : "text-muted-foreground",
                )}
              >
                {verifiedDocCount}/{claim.documents.length} verified
              </span>
            </div>
            <ul className="space-y-1">
              {claim.documents.map((doc) => (
                <li key={doc.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 transition-colors hover:border-border hover:bg-secondary/40">
                    <Checkbox
                      checked={verifiedDocs[doc.id] ?? false}
                      onCheckedChange={(value) => handleDocumentToggle(doc.id, value === true)}
                    />
                    <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                      {doc.name}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {truncateHash(doc.ipfsHash, 8, 6)}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <Label className="text-sm">Recommendation</Label>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {RECOMMENDATIONS.map((option) => {
              const active = recommendation === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setRecommendation(option.value)}
                  aria-pressed={active}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-all",
                    active
                      ? "border-primary bg-primary/5 text-foreground"
                      : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground",
                  )}
                >
                  <option.icon className="h-4 w-4" />
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="verifier-comments" className="text-sm">
            Verification notes
          </Label>
          <Textarea
            id="verifier-comments"
            rows={3}
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            placeholder="Summarise your findings, evidence checked and any caveats."
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="confidence" className="text-sm">
              Confidence
            </Label>
            <span className="text-sm font-medium text-foreground">{confidence}%</span>
          </div>
          <input
            id="confidence"
            type="range"
            min={0}
            max={100}
            value={confidence}
            onChange={(e) => setConfidence(Number(e.target.value))}
            className="h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-primary"
            aria-label="Verification confidence"
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-success" />
            Signed by {wallet?.address
              ? `${wallet.address.slice(0, 8)}…`
              : "your verifier wallet"}{" "}
            · {formatEth(0.0004)}
          </p>
          <Button variant="gradient" onClick={handleSubmit}>
            {signOpen ? <Loader2 className="animate-spin" /> : <ShieldCheck />}
            Sign &amp; submit report
          </Button>
        </div>
      </CardContent>

      <SignTransactionModal
        open={signOpen}
        onOpenChange={setSignOpen}
        to={chainMode ? claimRegistryAddress() : APP_CONFIG.contractAddress}
        valueEth={chainMode ? 0 : 0.0004}
        description={
          recommendation === "needs_info"
            ? `Request information · ${claim.claimNumber}`
            : `Verify ${claim.claimNumber}`
        }
        confirmLabel={
          recommendation === "needs_info" ? "Sign information request" : "Sign verification report"
        }
        onCommitted={chainMode ? undefined : handleCommitted}
        write={chainMode ? handleChainWrite : undefined}
      />
    </Card>
  );
}
