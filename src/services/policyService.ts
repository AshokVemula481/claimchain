import type { Policy, PolicyDraft, PolicyType } from "@/types";
import { db, persistDb } from "@/lib/mock";
import { ServiceError, mockId, respond } from "./base";

export interface PolicyFilters {
  type?: PolicyType | "all";
  status?: Policy["status"] | "all";
  search?: string;
}

function randomHex(length: number): string {
  const chars = "0123456789abcdef";
  let out = "";
  for (let i = 0; i < length; i += 1) out += chars[Math.floor(Math.random() * 16)];
  return out;
}

/**
 * Policy service — mock implementation.
 *
 * TODO(api): GET /api/policies, GET /api/policies/:id, POST /api/policies
 * TODO(web3): await policyRegistry.issuePolicy(...) then persist the tx hash.
 */
export const policyService = {
  async list(filters: PolicyFilters = {}): Promise<Policy[]> {
    return respond(() => {
      const { type = "all", status = "all", search = "" } = filters;
      const term = search.trim().toLowerCase();
      return db.policies.filter((policy) => {
        if (type !== "all" && policy.type !== type) return false;
        if (status !== "all" && policy.status !== status) return false;
        if (!term) return true;
        return (
          policy.policyNumber.toLowerCase().includes(term) ||
          policy.customerName.toLowerCase().includes(term) ||
          policy.assetDescription.toLowerCase().includes(term)
        );
      });
    });
  },

  async getById(id: string): Promise<Policy> {
    return respond(() => {
      const policy = db.policies.find((p) => p.id === id);
      if (!policy) throw new ServiceError(`Policy ${id} not found`, "NOT_FOUND");
      return policy;
    });
  },

  async listByCustomer(customerId: string): Promise<Policy[]> {
    return respond(() => db.policies.filter((p) => p.customerId === customerId));
  },

  async create(draft: PolicyDraft): Promise<Policy> {
    return respond(() => {
      const customer = db.users.find((u) => u.id === draft.customerId);
      if (!customer) throw new ServiceError("Customer not found", "NOT_FOUND");
      const insurer = db.users.find((u) => u.role === "insurer")!;
      const now = new Date().toISOString();
      const policy: Policy = {
        id: mockId("pol"),
        policyNumber: `CC-${draft.type.slice(0, 2).toUpperCase()}-2026-${String(
          1000 + db.policies.length * 7,
        ).padStart(4, "0")}`,
        type: draft.type,
        status: "pending",
        customerId: customer.id,
        customerName: customer.name,
        insurerId: insurer.id,
        insurerName: insurer.name,
        coverageAmount: draft.coverageAmount,
        premium: draft.premium,
        deductible: draft.deductible,
        currency: "USD",
        startDate: new Date(draft.startDate).toISOString(),
        endDate: new Date(draft.endDate).toISOString(),
        assetDescription: draft.assetDescription,
        hash: `0x${randomHex(64)}`,
        txHash: `0x${randomHex(64)}`,
        createdAt: now,
      };
      db.policies.unshift(policy);
      persistDb();
      return policy;
    });
  },

  async updateStatus(id: string, status: Policy["status"]): Promise<Policy> {
    return respond(() => {
      const policy = db.policies.find((p) => p.id === id);
      if (!policy) throw new ServiceError(`Policy ${id} not found`, "NOT_FOUND");
      policy.status = status;
      persistDb();
      return policy;
    });
  },

  async stats(): Promise<{
    total: number;
    active: number;
    totalCoverage: number;
    totalPremium: number;
  }> {
    return respond(() => ({
      total: db.policies.length,
      active: db.policies.filter((p) => p.status === "active").length,
      totalCoverage: db.policies.reduce((sum, p) => sum + p.coverageAmount, 0),
      totalPremium: db.policies.reduce((sum, p) => sum + p.premium, 0),
    }));
  },
};
