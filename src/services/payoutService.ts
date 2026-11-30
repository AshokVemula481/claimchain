import type { Claim, Payout, PayoutStatus } from "@/types";
import { db, persistDb } from "@/lib/mock";
import { APP_CONFIG } from "@/lib/constants";
import { ServiceError, respond } from "./base";
import { claimService } from "./claimService";
import { walletService } from "./walletService";

/**
 * Payout service — mock implementation.
 *
 * TODO(api): GET /api/payouts
 * TODO(web3): settlement.transfer(...) and reconcile the on-chain receipt.
 */
export const payoutService = {
  async list(status: PayoutStatus | "all" = "all"): Promise<Payout[]> {
    return respond(() => {
      const payouts = status === "all" ? db.payouts : db.payouts.filter((p) => p.status === status);
      return [...payouts].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    });
  },

  async stats(): Promise<{ paid: number; pending: number; processing: number; totalPaid: number }> {
    return respond(() => ({
      paid: db.payouts.filter((p) => p.status === "paid").length,
      pending: db.payouts.filter((p) => p.status === "pending").length,
      processing: db.payouts.filter((p) => p.status === "processing").length,
      totalPaid: db.payouts
        .filter((p) => p.status === "paid")
        .reduce((sum, p) => sum + p.amount, 0),
    }));
  },

  async updateStatus(id: string, status: PayoutStatus): Promise<Payout> {
    return respond(() => {
      const payout = db.payouts.find((p) => p.id === id);
      if (!payout) throw new ServiceError(`Payout ${id} not found`, "NOT_FOUND");
      if (payout.status !== "pending" || status !== "processing") {
        throw new ServiceError(
          `Only pending payouts can move to processing. Current status: ${payout.status}`,
          "INVALID_STATUS",
        );
      }
      payout.status = status;
      persistDb();
      return payout;
    });
  },

  async settleForClaim(
    claimId: string,
    actor: { wallet: string; name: string },
    signedTxHash?: string,
  ): Promise<{ payout: Payout; claim: Claim }> {
    const payout = db.payouts.find((p) => p.claimId === claimId);
    if (!payout) throw new ServiceError(`No payout found for claim ${claimId}`, "NOT_FOUND");
    return payoutService.settlePayout(payout.id, actor, signedTxHash);
  },

  async settlePayout(
    id: string,
    actor: { wallet: string; name: string },
    signedTxHash?: string,
  ): Promise<{ payout: Payout; claim: Claim }> {
    return respond(
      async () => {
        const payout = db.payouts.find((p) => p.id === id);
        if (!payout) throw new ServiceError(`Payout ${id} not found`, "NOT_FOUND");
        if (payout.status !== "pending" && payout.status !== "processing") {
          throw new ServiceError(
            `Only pending or processing payouts can be settled. Current status: ${payout.status}`,
            "INVALID_STATUS",
          );
        }
        const claim = db.claims.find((c) => c.id === payout.claimId);
        if (!claim) throw new ServiceError(`Claim ${payout.claimId} not found`, "NOT_FOUND");
        if (claim.status !== "approved") {
          throw new ServiceError(
            `Only approved claims can be settled. Current status: ${claim.status}`,
            "INVALID_STATUS",
          );
        }
        if (!actor.wallet || actor.wallet === "0x0") {
          throw new ServiceError(
            "A connected wallet is required to settle a payout",
            "WALLET_REQUIRED",
          );
        }

        const signedTx =
          signedTxHash ??
          (
            await walletService.signTransaction({
              to: APP_CONFIG.contractAddress,
              valueEth: 0.0012,
              description: `Settle ${claim.claimNumber}`,
            })
          ).txHash;
        // TODO(web3): broadcast the signed settlement and await the receipt before mutating state.
        const updatedClaim = await claimService.settle(claim.id, actor, signedTx);
        const updatedPayout = db.payouts.find((p) => p.id === id)!;
        return { payout: updatedPayout, claim: updatedClaim };
      },
      { min: 400, max: 700 },
    );
  },
};
