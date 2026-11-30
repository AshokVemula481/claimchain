import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/base", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/base")>();
  return {
    ...actual,
    delay: async () => undefined,
    respond: async <T>(producer: () => T | Promise<T>): Promise<Awaited<T>> => await producer(),
  };
});

import { ServiceError } from "@/services/base";
import { claimService } from "@/services/claimService";
import { payoutService } from "@/services/payoutService";
import { walletService } from "@/services/walletService";
import { db } from "@/lib/mock";
import {
  customerActor,
  firstActivePolicy,
  insurerActor,
  makeDraft,
  makeVerificationInput,
  resetTestState,
  verifierActor,
  verifyAllDocuments,
} from "./test-utils";

async function approvedClaimWithPayout() {
  const claim = await claimService.submit(
    makeDraft(firstActivePolicy().id),
    customerActor,
    "0xsubmit",
  );
  await claimService.assign(claim.id, verifierActor);
  await verifyAllDocuments(claim.id);
  await claimService.verify(claim.id, makeVerificationInput(), "0xverify");
  await claimService.decide(
    claim.id,
    "approved",
    "Covered loss approved for settlement.",
    insurerActor,
    "0xapprove",
  );
  const payout = db.payouts.find((item) => item.claimId === claim.id);
  if (!payout) throw new Error("Approval did not create a payout");
  return { claim, payout };
}

describe("payoutService", () => {
  beforeEach(() => resetTestState());

  it("settles only a processing payout for an approved claim atomically", async () => {
    const { claim, payout } = await approvedClaimWithPayout();
    await payoutService.updateStatus(payout.id, "processing");

    const result = await payoutService.settlePayout(payout.id, insurerActor, "0xsettle");

    expect(result.claim.status).toBe("paid");
    expect(result.payout).toMatchObject({ status: "paid", txHash: "0xsettle" });
    expect(result.payout.paidAt).toBeTruthy();
    expect(
      db.audit.some((event) => event.claimId === claim.id && event.eventName === "PayoutSettled"),
    ).toBe(true);
  });

  it("does not mutate state when wallet signing is rejected", async () => {
    const { claim, payout } = await approvedClaimWithPayout();
    await payoutService.updateStatus(payout.id, "processing");
    const auditCount = db.audit.length;
    const notificationCount = db.notifications.length;

    vi.spyOn(walletService, "signTransaction").mockRejectedValue(
      new ServiceError("Transaction rejected in wallet", "USER_REJECTED"),
    );

    await expect(payoutService.settlePayout(payout.id, insurerActor)).rejects.toMatchObject({
      code: "USER_REJECTED",
    });
    expect((await claimService.getById(claim.id)).status).toBe("approved");
    expect(payout.status).toBe("processing");
    expect(payout.paidAt).toBeUndefined();
    expect(db.audit).toHaveLength(auditCount);
    expect(db.notifications).toHaveLength(notificationCount);
  });

  it("requires the linked claim to still be approved", async () => {
    const payout = db.payouts.find((item) => item.status === "processing");
    const claim = db.claims.find((item) => item.id === payout?.claimId);
    if (!payout || !claim) throw new Error("Seed data has no processing payout");
    claim.status = "verified";

    await expect(
      payoutService.settlePayout(payout.id, insurerActor, "0xsettle"),
    ).rejects.toMatchObject({ code: "INVALID_STATUS" });
    expect(payout.status).toBe("processing");
  });

  it("settles a freshly approved claim directly from the claim decision panel", async () => {
    const { claim, payout } = await approvedClaimWithPayout();

    const result = await payoutService.settleForClaim(claim.id, insurerActor, "0xsettle-direct");

    expect(result.claim.status).toBe("paid");
    expect(result.payout.status).toBe("paid");
    expect(payout.status).toBe("paid");
  });

  it("rejects invalid payout transitions and missing payouts", async () => {
    const payout = db.payouts.find((item) => item.status === "paid");
    if (!payout) throw new Error("Seed data has no paid payout");

    await expect(payoutService.updateStatus(payout.id, "processing")).rejects.toMatchObject({
      code: "INVALID_STATUS",
    });
    await expect(
      payoutService.settleForClaim("clm_missing", insurerActor, "0xsettle"),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
