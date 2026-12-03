import type {
  Claim,
  ClaimDraft,
  ClaimFilters,
  ClaimStatus,
  Document,
  PolicyType,
  TimelineStep,
  VerifierChecklistItem,
} from "@/types";
import { db, persistDb } from "@/lib/mock";
import { useUIStore } from "@/store/ui";
import { createStatusNotification } from "./notificationService";
import { ServiceError, mockId, respond } from "./base";

export interface ClaimWriteHooks {
  onSubmitted?: (txHash: string) => void;
}

export interface VerificationInput {
  checklist: VerifierChecklistItem[];
  recommendation: "approve" | "reject" | "needs_info";
  comments: string;
  confidence: number;
  verifierId: string;
  verifierName: string;
  verifierWallet: string;
}

export interface ClaimStats {
  total: number;
  statusCounts: Record<ClaimStatus, number>;
  totalClaimed: number;
  totalPaid: number;
  totalPending: number;
  approvalRate: number;
  averageSettlementDays: number;
  averageFraudScore: number;
}

const ALL_STATUSES: ClaimStatus[] = [
  "submitted",
  "under_verification",
  "verified",
  "approved",
  "paid",
  "info_requested",
  "rejected",
];

function randomHex(length: number): string {
  const chars = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < length; i += 1) out += chars[Math.floor(Math.random() * 16)];
  return out;
}

function emptyStatusCounts(): Record<ClaimStatus, number> {
  return ALL_STATUSES.reduce(
    (acc, status) => ({ ...acc, [status]: 0 }),
    {} as Record<ClaimStatus, number>,
  );
}

function appendStep(
  claim: Claim,
  status: ClaimStatus,
  label: string,
  actor: string,
  actorName: string,
  note?: string,
  txHash?: string,
): void {
  const step: TimelineStep = {
    status,
    label,
    actor,
    actorName,
    timestamp: new Date().toISOString(),
    note,
    txHash: txHash ?? `0x${randomHex(64)}`,
  };
  claim.timeline.push(step);
  claim.updatedAt = step.timestamp ?? new Date().toISOString();
}

function walletFor(idOrWallet: string): string {
  if (idOrWallet.startsWith("0x")) return idOrWallet;
  return db.users.find((user) => user.id === idOrWallet)?.walletAddress ?? idOrWallet;
}

function logAudit(
  eventName: string,
  claim: Claim,
  actor: string,
  actorName: string,
  txHash?: string,
): void {
  const actorWallet = walletFor(actor);
  db.audit.unshift({
    id: mockId("evt"),
    eventName,
    txHash: txHash ?? `0x${randomHex(64)}`,
    blockNumber: 6_480_000 + Math.floor(Math.random() * 9000),
    actor: actorWallet,
    actorName,
    claimId: claim.id,
    policyId: claim.policyId,
    timestamp: new Date().toISOString(),
    gasUsed: 42_000 + Math.floor(Math.random() * 60_000),
    status: "confirmed",
    from: actorWallet,
    to: walletFor(claim.insurerId),
    valueEth: 0,
  });
}

/**
 * Claim service — mock implementation.
 *
 * TODO(api): GET/POST /api/claims, PATCH /api/claims/:id/status
 * TODO(web3): call claimRegistry.submit/verify/approve/settle and await receipt.
 */
export const claimService = {
  async list(filters: ClaimFilters = {}): Promise<Claim[]> {
    return respond(() => {
      const { status = "all", type = "all", search = "", sort = "recent" } = filters;
      const term = search.trim().toLowerCase();
      let result = db.claims.filter((claim) => {
        if (status !== "all" && claim.status !== status) return false;
        if (type !== "all" && claim.policyType !== type) return false;
        if (!term) return true;
        return (
          claim.claimNumber.toLowerCase().includes(term) ||
          claim.customerName.toLowerCase().includes(term) ||
          claim.description.toLowerCase().includes(term) ||
          claim.policyNumber.toLowerCase().includes(term)
        );
      });
      result = [...result].sort((a, b) => {
        if (sort === "amount_desc") return b.amount - a.amount;
        if (sort === "amount_asc") return a.amount - b.amount;
        return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
      });
      return result;
    });
  },

  async getById(id: string): Promise<Claim> {
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      return claim;
    });
  },

  async listByCustomer(customerId: string, filters: ClaimFilters = {}): Promise<Claim[]> {
    return respond(() => {
      const { status = "all", type = "all", search = "", sort = "recent" } = filters;
      const term = search.trim().toLowerCase();
      let result = db.claims.filter((c) => c.customerId === customerId);
      if (status !== "all") result = result.filter((c) => c.status === status);
      if (type !== "all") result = result.filter((c) => c.policyType === type);
      if (term) {
        result = result.filter(
          (c) =>
            c.claimNumber.toLowerCase().includes(term) ||
            c.description.toLowerCase().includes(term),
        );
      }
      result = [...result].sort((a, b) => {
        if (sort === "amount_desc") return b.amount - a.amount;
        if (sort === "amount_asc") return a.amount - b.amount;
        return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
      });
      return result;
    });
  },

  async verificationQueue(): Promise<Claim[]> {
    return respond(() =>
      db.claims
        .filter((c) => c.status === "submitted" || c.status === "under_verification")
        .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()),
    );
  },

  async insurerQueue(): Promise<Claim[]> {
    return respond(() =>
      db.claims
        .filter((c) => c.status === "verified")
        .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime()),
    );
  },

  async assign(
    id: string,
    actor: { wallet: string; name: string },
    _verifierId?: string,
    _hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    void _verifierId;
    void _hooks;
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "submitted") {
        throw new ServiceError(
          `Only submitted claims can be assigned. Current status: ${claim.status}`,
          "INVALID_STATUS",
        );
      }
      claim.status = "under_verification";
      appendStep(claim, "under_verification", "Verification Started", actor.wallet, actor.name);
      logAudit("ClaimAssigned", claim, actor.wallet, actor.name);
      createStatusNotification(claim, "under_verification");
      persistDb();
      return claim;
    });
  },

  async submit(
    draft: ClaimDraft,
    actor: { id: string; name: string; wallet: string; insurerId: string; insurerName: string },
    signedTxHash?: string,
    _hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    void _hooks;
    return respond(
      () => {
        const policy = db.policies.find((p) => p.id === draft.policyId);
        if (!policy) throw new ServiceError("Selected policy not found", "NOT_FOUND");
        const now = new Date().toISOString();
        const anchoredTxHash = signedTxHash ?? `0x${randomHex(64)}`;
        const claim: Claim = {
          id: mockId("clm"),
          claimNumber: `CLM-2026-${String(2400 + db.claims.length).padStart(4, "0")}`,
          policyId: policy.id,
          policyNumber: policy.policyNumber,
          policyType: policy.type,
          customerId: policy.customerId,
          customerName: policy.customerName,
          insurerId: policy.insurerId,
          insurerName: policy.insurerName,
          amount: draft.amount,
          currency: "USD",
          status: "submitted",
          incidentDate: draft.incidentDate,
          submittedAt: now,
          updatedAt: now,
          description: draft.description,
          location: draft.location,
          documents: draft.documents,
          timeline: [],
          fraudScore: Math.round(6 + Math.random() * 28),
          txHash: anchoredTxHash,
        };
        appendStep(
          claim,
          "submitted",
          "Claim Submitted",
          actor.wallet,
          actor.name,
          `${draft.documents.length} document(s) hashed to IPFS.`,
          anchoredTxHash,
        );
        db.claims.unshift(claim);
        logAudit("ClaimSubmitted", claim, actor.wallet, actor.name, anchoredTxHash);
        createStatusNotification(claim, "submitted");
        persistDb();
        return claim;
      },
      { min: 400, max: 900 },
    );
  },

  async markDocumentVerified(id: string, documentId: string, verified: boolean): Promise<Claim> {
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "under_verification") {
        throw new ServiceError(
          `Only claims under verification can have documents verified. Current status: ${claim.status}`,
          "INVALID_STATUS",
        );
      }
      const document = claim.documents.find((doc) => doc.id === documentId);
      if (!document) throw new ServiceError(`Document ${documentId} not found`, "NOT_FOUND");
      document.verifiedOnChain = verified;
      persistDb();
      return claim;
    });
  },

  async verify(
    id: string,
    input: VerificationInput,
    signedTxHash?: string,
    _hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    void _hooks;
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "under_verification") {
        throw new ServiceError(
          `Only claims under verification can be verified. Current status: ${claim.status}`,
          "INVALID_STATUS",
        );
      }
      const strictDocuments = useUIStore.getState().settings.strictDocumentVerification;
      if (strictDocuments) {
        const unverified = claim.documents.filter((doc) => !doc.verifiedOnChain);
        if (unverified.length > 0) {
          throw new ServiceError(
            `Mark all ${unverified.length} document(s) as verified before submitting this report.`,
            "DOCUMENTS_NOT_VERIFIED",
          );
        }
      }

      const now = new Date().toISOString();
      claim.verifierId = input.verifierId;
      claim.verifierReport = {
        id: mockId("vr"),
        claimId: claim.id,
        verifiedBy: input.verifierWallet,
        verifierName: input.verifierName,
        verifiedAt: now,
        checklist: input.checklist,
        recommendation: input.recommendation,
        comments: input.comments,
        confidence: input.confidence,
      };
      if (!strictDocuments) {
        claim.documents = claim.documents.map((doc) => ({ ...doc, verifiedOnChain: true }));
      }

      claim.status = "verified";
      appendStep(
        claim,
        "verified",
        "Evidence Verified",
        input.verifierWallet,
        input.verifierName,
        `${input.comments} (${input.recommendation === "reject" ? "flagged for insurer decision" : input.recommendation === "needs_info" ? "additional information flagged for insurer" : "recommended for approval"})`,
        signedTxHash,
      );
      logAudit("EvidenceVerified", claim, input.verifierWallet, input.verifierName, signedTxHash);
      createStatusNotification(claim, "verified");
      persistDb();
      return claim;
    });
  },

  async flag(
    id: string,
    comments: string,
    actor: { wallet: string; name: string },
    _hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    void _hooks;
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "under_verification") {
        throw new ServiceError(
          `Only claims under verification can be flagged. Current status: ${claim.status}`,
          "INVALID_STATUS",
        );
      }
      claim.status = "info_requested";
      claim.infoRequest = comments;
      appendStep(
        claim,
        "info_requested",
        "Information Requested",
        actor.wallet,
        actor.name,
        comments,
      );
      logAudit("InfoRequested", claim, actor.wallet, actor.name);
      createStatusNotification(claim, "info_requested");
      persistDb();
      return claim;
    });
  },

  async decide(
    id: string,
    decision: "approved" | "rejected",
    reason: string,
    actor: { wallet: string; name: string },
    signedTxHash?: string,
    _approvedAmount?: number,
    _hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    void _approvedAmount;
    void _hooks;
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "verified") {
        throw new ServiceError(
          `Only verified claims can be decided. Current status: ${claim.status}`,
          "INVALID_STATUS",
        );
      }
      claim.status = decision;
      claim.decisionReason = reason;
      appendStep(
        claim,
        decision,
        decision === "approved" ? "Claim Approved" : "Claim Rejected",
        actor.wallet,
        actor.name,
        reason,
        signedTxHash,
      );
      logAudit(
        decision === "approved" ? "ClaimApproved" : "ClaimRejected",
        claim,
        actor.wallet,
        actor.name,
        signedTxHash,
      );

      if (decision === "approved") {
        db.payouts.unshift({
          id: mockId("pay"),
          claimId: claim.id,
          claimNumber: claim.claimNumber,
          customerId: claim.customerId,
          customerName: claim.customerName,
          amount: claim.amount,
          currency: claim.currency,
          status: "pending",
          method: "bank_transfer",
          createdAt: new Date().toISOString(),
          txHash: signedTxHash ?? `0x${randomHex(64)}`,
        });
      }
      createStatusNotification(claim, decision);
      persistDb();
      return claim;
    });
  },

  async requestInfo(
    id: string,
    message: string,
    actor: { wallet: string; name: string },
    _hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    void _hooks;
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "under_verification" && claim.status !== "verified") {
        throw new ServiceError(
          `Information cannot be requested for a ${claim.status} claim`,
          "INVALID_STATUS",
        );
      }
      claim.status = "info_requested";
      claim.infoRequest = message;
      appendStep(
        claim,
        "info_requested",
        "Information Requested",
        actor.wallet,
        actor.name,
        message,
      );
      logAudit("InfoRequested", claim, actor.wallet, actor.name);
      createStatusNotification(claim, "info_requested");
      persistDb();
      return claim;
    });
  },

  async respondToInfo(
    id: string,
    newDocumentHashes: string[],
    actor?: { wallet: string; name: string },
    documents?: Document[],
    _hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    void _hooks;
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "info_requested") {
        throw new ServiceError(
          `Only claims awaiting information can receive a response. Current status: ${claim.status}`,
          "INVALID_STATUS",
        );
      }
      if (newDocumentHashes.length === 0) {
        throw new ServiceError("Attach at least one new document", "INVALID_INPUT");
      }

      const provided = documents ?? [];
      claim.documents.push(
        ...newDocumentHashes.map((hash, index) => {
          const document = provided[index];
          return (
            document ?? {
              id: mockId("doc"),
              name: `Additional evidence ${index + 1}`,
              type: "other",
              size: 0,
              mimeType: "application/octet-stream",
              ipfsHash: hash,
              uploadedAt: new Date().toISOString(),
              verifiedOnChain: false,
              uploadedBy: "policyholder",
            }
          );
        }),
      );
      claim.status = "under_verification";
      appendStep(
        claim,
        "under_verification",
        "Information Provided",
        actor?.wallet ?? claim.customerId,
        actor?.name ?? claim.customerName,
        `${newDocumentHashes.length} additional document(s) attached.`,
      );
      createStatusNotification(claim, "under_verification");
      persistDb();
      return claim;
    });
  },

  async settle(
    id: string,
    actor: { wallet: string; name: string },
    signedTxHash?: string,
  ): Promise<Claim> {
    return respond(() => {
      const claim = db.claims.find((c) => c.id === id);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      if (claim.status !== "approved") {
        throw new ServiceError(
          `Only approved claims can be settled. Current status: ${claim.status}`,
          "INVALID_STATUS",
        );
      }
      claim.status = "paid";
      claim.settlementDays = claim.settlementDays ?? 2;
      appendStep(
        claim,
        "paid",
        "Payout Settled",
        actor.wallet,
        actor.name,
        "Funds transferred to policyholder.",
        signedTxHash,
      );
      logAudit("PayoutSettled", claim, actor.wallet, actor.name, signedTxHash);
      const payout = db.payouts.find((p) => p.claimId === claim.id);
      if (payout) {
        payout.status = "paid";
        payout.paidAt = new Date().toISOString();
        if (signedTxHash) payout.txHash = signedTxHash;
      }
      createStatusNotification(claim, "paid");
      persistDb();
      return claim;
    });
  },

  async stats(scope: { customerId?: string; verifierId?: string } = {}): Promise<ClaimStats> {
    return respond(() => {
      let claims = db.claims;
      if (scope.customerId) claims = claims.filter((c) => c.customerId === scope.customerId);
      if (scope.verifierId) claims = claims.filter((c) => c.verifierId === scope.verifierId);

      const statusCounts = emptyStatusCounts();
      claims.forEach((c) => {
        statusCounts[c.status] += 1;
      });

      const settled = claims.filter((c) => c.status === "approved" || c.status === "paid");
      const rejected = claims.filter((c) => c.status === "rejected");
      const paid = claims.filter((c) => c.status === "paid");
      const paidWithDays = paid.filter((c) => c.settlementDays != null);

      return {
        total: claims.length,
        statusCounts,
        totalClaimed: claims.reduce((sum, c) => sum + c.amount, 0),
        totalPaid: paid.reduce((sum, c) => sum + c.amount, 0),
        totalPending: claims
          .filter((c) => !["paid", "rejected"].includes(c.status))
          .reduce((sum, c) => sum + c.amount, 0),
        approvalRate:
          settled.length + rejected.length === 0
            ? 0
            : Math.round((settled.length / (settled.length + rejected.length)) * 100),
        averageSettlementDays:
          paidWithDays.length === 0
            ? 0
            : Math.round(
                paidWithDays.reduce((sum, c) => sum + (c.settlementDays ?? 0), 0) /
                  paidWithDays.length,
              ),
        averageFraudScore:
          claims.length === 0
            ? 0
            : Math.round(claims.reduce((sum, c) => sum + c.fraudScore, 0) / claims.length),
      };
    });
  },

  async activity(limit = 6, customerId?: string): Promise<Claim[]> {
    return respond(() => {
      let claims = db.claims;
      if (customerId) claims = claims.filter((c) => c.customerId === customerId);
      return [...claims]
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, limit);
    });
  },

  async monthlyVolume(months = 8): Promise<{ month: string; claimed: number; paid: number }[]> {
    return respond(() => {
      const result: { month: string; claimed: number; paid: number }[] = [];
      const now = new Date();
      for (let i = months - 1; i >= 0; i -= 1) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = date.toLocaleString("en-US", { month: "short" });
        const claimed = db.claims
          .filter((c) => {
            const d = new Date(c.submittedAt);
            return d.getMonth() === date.getMonth() && d.getFullYear() === date.getFullYear();
          })
          .reduce((sum, c) => sum + c.amount, 0);
        const paid = db.claims
          .filter((c) => {
            const d = new Date(c.updatedAt);
            return (
              c.status === "paid" &&
              d.getMonth() === date.getMonth() &&
              d.getFullYear() === date.getFullYear()
            );
          })
          .reduce((sum, c) => sum + c.amount, 0);
        result.push({ month: label, claimed, paid });
      }
      return result;
    });
  },

  policyTypes(): PolicyType[] {
    return ["health", "vehicle", "life", "property"];
  },
};

