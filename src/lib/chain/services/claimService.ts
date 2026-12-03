import type { Claim, ClaimDraft, ClaimFilters, ClaimStatus, Document, PolicyType } from "@/types";
import type {
  ClaimStats,
  ClaimWriteHooks,
  VerificationInput,
} from "@/services/claimService";
import { ServiceError } from "@/services/base";
import { chainCall } from "../errors";
import { loadChainSnapshot, normalizeAddress } from "../data";
import {
  assignClaimOnChain,
  decideClaimOnChain,
  flagClaimOnChain,
  markDocumentVerifiedOnChain,
  requestInfoOnChain,
  respondToInfoOnChain,
  submitClaimOnChain,
  verifyClaimOnChain,
} from "../claimWrites";

type ClaimService = typeof import("@/services/claimService").claimService;

const ALL_STATUSES: ClaimStatus[] = [
  "submitted",
  "under_verification",
  "verified",
  "approved",
  "paid",
  "info_requested",
  "rejected",
];

function unavailable(): never {
  throw new ServiceError("Not available yet (Phase 6E)", "NOT_AVAILABLE");
}

function emptyStatusCounts(): Record<ClaimStatus, number> {
  return ALL_STATUSES.reduce(
    (counts, status) => ({ ...counts, [status]: 0 }),
    {} as Record<ClaimStatus, number>,
  );
}

function sortClaims(claims: Claim[], sort: ClaimFilters["sort"] = "recent"): Claim[] {
  return [...claims].sort((a, b) => {
    if (sort === "amount_desc") return b.amount - a.amount;
    if (sort === "amount_asc") return a.amount - b.amount;
    return new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime();
  });
}

function filterClaims(claims: Claim[], filters: ClaimFilters): Claim[] {
  const { status = "all", type = "all", search = "", sort = "recent" } = filters;
  const term = search.trim().toLowerCase();
  return sortClaims(
    claims.filter((claim) => {
      if (status !== "all" && claim.status !== status) return false;
      if (type !== "all" && claim.policyType !== type) return false;
      if (!term) return true;
      return (
        claim.claimNumber.toLowerCase().includes(term) ||
        claim.customerName.toLowerCase().includes(term) ||
        claim.description.toLowerCase().includes(term) ||
        claim.policyNumber.toLowerCase().includes(term)
      );
    }),
    sort,
  );
}

export const chainClaimService = {
  async list(filters: ClaimFilters = {}): Promise<Claim[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      return filterClaims(snapshot.claims, filters);
    });
  },

  async getById(id: string): Promise<Claim> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const normalized = id.replace(/^claim:/, "");
      const claim = snapshot.claims.find((item) => item.id === normalized);
      if (!claim) throw new ServiceError(`Claim ${id} not found`, "NOT_FOUND");
      return claim;
    });
  },

  async listByCustomer(customerId: string, filters: ClaimFilters = {}): Promise<Claim[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const address = normalizeAddress(customerId);
      return filterClaims(
        snapshot.claims.filter(
          (claim) =>
            claim.customerId.toLowerCase() === customerId.toLowerCase() ||
            normalizeAddress(claim.customerId) === address,
        ),
        filters,
      );
    });
  },

  async verificationQueue(): Promise<Claim[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      return snapshot.claims
        .filter((claim) => claim.status === "submitted" || claim.status === "under_verification")
        .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());
    });
  },

  async insurerQueue(): Promise<Claim[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      return snapshot.claims
        .filter((claim) => claim.status === "verified")
        .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());
    });
  },

  async assign(
    id: string,
    _actor: { wallet: string; name: string },
    verifierId?: string,
    hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    return (await assignClaimOnChain(id, verifierId, hooks)).claim;
  },

  async submit(
    draft: ClaimDraft,
    _actor: { id: string; name: string; wallet: string; insurerId: string; insurerName: string },
    _signedTxHash?: string,
    hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    return (await submitClaimOnChain(draft, hooks)).claim;
  },

  async markDocumentVerified(id: string, documentId: string, verified: boolean): Promise<Claim> {
    return markDocumentVerifiedOnChain(id, documentId, verified);
  },

  async verify(
    id: string,
    input: VerificationInput,
    _signedTxHash?: string,
    hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    return (await verifyClaimOnChain(id, input, hooks)).claim;
  },

  async flag(
    id: string,
    comments: string,
    _actor: { wallet: string; name: string },
    hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    return (await flagClaimOnChain(id, comments, hooks)).claim;
  },

  async decide(
    id: string,
    decision: "approved" | "rejected",
    reason: string,
    _actor: { wallet: string; name: string },
    _signedTxHash?: string,
    approvedAmount?: number,
    hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    const amount = approvedAmount ?? (await this.getById(id)).amount;
    return (await decideClaimOnChain(id, decision, reason, amount, hooks)).claim;
  },

  async requestInfo(
    id: string,
    message: string,
    _actor: { wallet: string; name: string },
    hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    return (await requestInfoOnChain(id, message, hooks)).claim;
  },

  async respondToInfo(
    id: string,
    newDocumentHashes: string[],
    _actor?: { wallet: string; name: string },
    documents?: Document[],
    hooks?: ClaimWriteHooks,
  ): Promise<Claim> {
    return (await respondToInfoOnChain(id, newDocumentHashes, documents, hooks)).claim;
  },

  async settle(): Promise<Claim> {
    return unavailable();
  },

  async stats(scope: { customerId?: string; verifierId?: string } = {}): Promise<ClaimStats> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      let claims = snapshot.claims;
      if (scope.customerId) {
        const address = normalizeAddress(scope.customerId);
        claims = claims.filter(
          (claim) =>
            claim.customerId.toLowerCase() === scope.customerId!.toLowerCase() ||
            normalizeAddress(claim.customerId) === address,
        );
      }
      if (scope.verifierId) {
        const address = normalizeAddress(scope.verifierId);
        claims = claims.filter(
          (claim) =>
            claim.verifierId?.toLowerCase() === scope.verifierId!.toLowerCase() ||
            (claim.verifierId ? normalizeAddress(claim.verifierId) === address : false),
        );
      }

      const statusCounts = emptyStatusCounts();
      claims.forEach((claim) => {
        statusCounts[claim.status] += 1;
      });

      const settled = claims.filter(
        (claim) => claim.status === "approved" || claim.status === "paid",
      );
      const rejected = claims.filter((claim) => claim.status === "rejected");
      const paid = claims.filter((claim) => claim.status === "paid");
      const paidWithDays = paid.filter((claim) => claim.settlementDays != null);

      return {
        total: claims.length,
        statusCounts,
        totalClaimed: claims.reduce((sum, claim) => sum + claim.amount, 0),
        totalPaid: paid.reduce((sum, claim) => sum + claim.amount, 0),
        totalPending: claims
          .filter((claim) => !["paid", "rejected"].includes(claim.status))
          .reduce((sum, claim) => sum + claim.amount, 0),
        approvalRate:
          settled.length + rejected.length === 0
            ? 0
            : Math.round((settled.length / (settled.length + rejected.length)) * 100),
        averageSettlementDays:
          paidWithDays.length === 0
            ? 0
            : Math.round(
                paidWithDays.reduce((sum, claim) => sum + (claim.settlementDays ?? 0), 0) /
                  paidWithDays.length,
              ),
        averageFraudScore:
          claims.length === 0
            ? 0
            : Math.round(claims.reduce((sum, claim) => sum + claim.fraudScore, 0) / claims.length),
      };
    });
  },

  async activity(limit = 6, customerId?: string): Promise<Claim[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      let claims = snapshot.claims;
      if (customerId) {
        const address = normalizeAddress(customerId);
        claims = claims.filter(
          (claim) =>
            claim.customerId.toLowerCase() === customerId.toLowerCase() ||
            normalizeAddress(claim.customerId) === address,
        );
      }
      return [...claims]
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, limit);
    });
  },

  async monthlyVolume(months = 8): Promise<{ month: string; claimed: number; paid: number }[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const result: { month: string; claimed: number; paid: number }[] = [];
      const now = new Date();
      for (let i = months - 1; i >= 0; i -= 1) {
        const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const label = date.toLocaleString("en-US", { month: "short" });
        const claimed = snapshot.claims
          .filter((claim) => {
            const submitted = new Date(claim.submittedAt);
            return (
              submitted.getMonth() === date.getMonth() &&
              submitted.getFullYear() === date.getFullYear()
            );
          })
          .reduce((sum, claim) => sum + claim.amount, 0);
        const paid = snapshot.claims
          .filter((claim) => {
            const updated = new Date(claim.updatedAt);
            return (
              claim.status === "paid" &&
              updated.getMonth() === date.getMonth() &&
              updated.getFullYear() === date.getFullYear()
            );
          })
          .reduce((sum, claim) => sum + claim.amount, 0);
        result.push({ month: label, claimed, paid });
      }
      return result;
    });
  },

  policyTypes(): PolicyType[] {
    return ["health", "vehicle", "life", "property"];
  },
} satisfies ClaimService;
