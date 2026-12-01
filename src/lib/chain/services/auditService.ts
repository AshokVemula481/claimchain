import type { AuditEvent } from "@/types";
import type { AuditFilters } from "@/services/auditService";
import { chainCall } from "../errors";
import { buildAuditEvents, loadChainSnapshot } from "../data";

type AuditService = typeof import("@/services/auditService").auditService;

export const chainAuditService = {
  async list(filters: AuditFilters = {}): Promise<AuditEvent[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const { eventName = "all", search = "", claimId } = filters;
      const term = search.trim().toLowerCase();
      return buildAuditEvents(snapshot).filter((event) => {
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
      });
    });
  },

  async stats(): Promise<{
    totalEvents: number;
    confirmed: number;
    pending: number;
    uniqueActors: number;
    latestBlock: number;
  }> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const events = buildAuditEvents(snapshot);
      return {
        totalEvents: events.length,
        confirmed: events.filter((event) => event.status === "confirmed").length,
        pending: events.filter((event) => event.status === "pending").length,
        uniqueActors: new Set(events.map((event) => event.actor)).size,
        latestBlock: snapshot.latestBlock,
      };
    });
  },

  async eventNames(): Promise<string[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      return Array.from(new Set(buildAuditEvents(snapshot).map((event) => event.eventName))).sort();
    });
  },
} satisfies AuditService;
