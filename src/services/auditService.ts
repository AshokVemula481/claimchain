import type { AuditEvent } from "@/types";
import { db } from "@/lib/mock";
import { respond } from "./base";

export interface AuditFilters {
  eventName?: string | "all";
  search?: string;
  claimId?: string;
}

/**
 * Audit service — mock implementation of the on-chain event log.
 *
 * TODO(web3): Use a subgraph or `contract.queryFilter()` to read real events.
 * TODO(api): GET /api/audit
 */
export const auditService = {
  async list(filters: AuditFilters = {}): Promise<AuditEvent[]> {
    return respond(() => {
      const { eventName = "all", search = "", claimId } = filters;
      const term = search.trim().toLowerCase();
      return db.audit
        .filter((event) => {
          if (claimId && event.claimId !== claimId) return false;
          if (eventName !== "all" && event.eventName !== eventName) return false;
          if (!term) return true;
          return (
            event.txHash.toLowerCase().includes(term) ||
            event.eventName.toLowerCase().includes(term) ||
            event.actor.toLowerCase().includes(term) ||
            (event.actorName ?? "").toLowerCase().includes(term) ||
            String(event.blockNumber).includes(term)
          );
        })
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    });
  },

  async stats(): Promise<{
    totalEvents: number;
    confirmed: number;
    pending: number;
    uniqueActors: number;
    latestBlock: number;
  }> {
    return respond(() => {
      const latestBlock = db.audit.reduce((max, e) => Math.max(max, e.blockNumber), 0);
      return {
        totalEvents: db.audit.length,
        confirmed: db.audit.filter((e) => e.status === "confirmed").length,
        pending: db.audit.filter((e) => e.status === "pending").length,
        uniqueActors: new Set(db.audit.map((e) => e.actor)).size,
        latestBlock,
      };
    });
  },

  async eventNames(): Promise<string[]> {
    return respond(() => Array.from(new Set(db.audit.map((e) => e.eventName))).sort());
  },
};
