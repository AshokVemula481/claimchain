import type { Payout, PayoutStatus } from "@/types";
import { mockClaims } from "./claims";

const METHODS: Payout["method"][] = ["bank_transfer", "usdc", "usdc", "eth"];

export const mockPayouts: Payout[] = mockClaims
  .filter((c) => c.status === "paid" || c.status === "approved")
  .map((claim, i) => {
    const status: PayoutStatus =
      claim.status === "paid" ? "paid" : i % 3 === 0 ? "processing" : "pending";
    const createdAt = claim.updatedAt;
    const settledStep = claim.timeline.find((step) => step.status === "paid");
    return {
      id: `pay_${String(i + 1).padStart(3, "0")}`,
      claimId: claim.id,
      claimNumber: claim.claimNumber,
      customerId: claim.customerId,
      customerName: claim.customerName,
      amount: claim.amount,
      currency: claim.currency,
      status,
      method: METHODS[i % METHODS.length],
      createdAt,
      paidAt: settledStep?.timestamp ?? undefined,
      txHash: settledStep?.txHash ?? claim.txHash,
    };
  });
