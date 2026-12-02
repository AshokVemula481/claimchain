import type { Policy, PolicyDraft, PolicyStatus } from "@/types";
import { ServiceError } from "@/services/base";
import { chainCall } from "../errors";
import { loadChainSnapshot, normalizeAddress } from "../data";
import { createPolicyOnChain, updatePolicyStatusOnChain } from "../policyWrites";

type PolicyService = typeof import("@/services/policyService").policyService;
type PolicyFilters = Parameters<PolicyService["list"]>[0];

export const chainPolicyService = {
  async list(filters: PolicyFilters = {}): Promise<Policy[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const { type = "all", status = "all", search = "" } = filters;
      const term = search.trim().toLowerCase();
      return snapshot.policies
        .filter((policy) => {
          if (type !== "all" && policy.type !== type) return false;
          if (status !== "all" && policy.status !== status) return false;
          if (!term) return true;
          return (
            policy.policyNumber.toLowerCase().includes(term) ||
            policy.customerName.toLowerCase().includes(term) ||
            policy.assetDescription.toLowerCase().includes(term)
          );
        })
        .sort((a, b) => Number(b.id) - Number(a.id));
    });
  },

  async getById(id: string): Promise<Policy> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const normalized = id.replace(/^policy:/, "");
      const policy = snapshot.policies.find((item) => item.id === normalized);
      if (!policy) throw new ServiceError(`Policy ${id} not found`, "NOT_FOUND");
      return policy;
    });
  },

  async listByCustomer(customerId: string): Promise<Policy[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const address = normalizeAddress(customerId);
      return snapshot.policies
        .filter(
          (policy) =>
            policy.customerId.toLowerCase() === customerId.toLowerCase() ||
            normalizeAddress(policy.customerId) === address,
        )
        .sort((a, b) => Number(b.id) - Number(a.id));
    });
  },

  async create(draft: PolicyDraft): Promise<Policy> {
    return chainCall(async () => {
      const { policy } = await createPolicyOnChain(draft);
      return policy;
    });
  },

  async updateStatus(id: string, status: PolicyStatus): Promise<Policy> {
    return chainCall(async () => {
      const { policy } = await updatePolicyStatusOnChain(id, status);
      return policy;
    });
  },

  async stats(): Promise<{
    total: number;
    active: number;
    totalCoverage: number;
    totalPremium: number;
  }> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      return {
        total: snapshot.policies.length,
        active: snapshot.policies.filter((policy) => policy.status === "active").length,
        totalCoverage: snapshot.policies.reduce((sum, policy) => sum + policy.coverageAmount, 0),
        totalPremium: snapshot.policies.reduce((sum, policy) => sum + policy.premium, 0),
      };
    });
  },
} satisfies PolicyService;
