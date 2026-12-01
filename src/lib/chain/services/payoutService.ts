import type { Claim, Payout, PayoutStatus } from "@/types";
import { ServiceError } from "@/services/base";
import { chainCall } from "../errors";
import { buildPayouts, loadChainSnapshot } from "../data";

type PayoutService = typeof import("@/services/payoutService").payoutService;

function unavailable(): never {
  throw new ServiceError("Not available yet (Phase 6E)", "NOT_AVAILABLE");
}

export const chainPayoutService = {
  async list(status: PayoutStatus | "all" = "all"): Promise<Payout[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const payouts = buildPayouts(snapshot);
      return status === "all" ? payouts : payouts.filter((payout) => payout.status === status);
    });
  },

  async stats(): Promise<{ paid: number; pending: number; processing: number; totalPaid: number }> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const payouts = buildPayouts(snapshot);
      return {
        paid: payouts.filter((payout) => payout.status === "paid").length,
        pending: payouts.filter((payout) => payout.status === "pending").length,
        processing: payouts.filter((payout) => payout.status === "processing").length,
        totalPaid: payouts
          .filter((payout) => payout.status === "paid")
          .reduce((sum, payout) => sum + payout.amount, 0),
      };
    });
  },

  async updateStatus(): Promise<Payout> {
    return unavailable();
  },

  async settleForClaim(): Promise<{ payout: Payout; claim: Claim }> {
    return unavailable();
  },

  async settlePayout(): Promise<{ payout: Payout; claim: Claim }> {
    return unavailable();
  },
} satisfies PayoutService;
