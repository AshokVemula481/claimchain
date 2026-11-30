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
import { db } from "@/lib/mock";
import { useUIStore } from "@/store/ui";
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

async function submittedClaim() {
  const policy = firstActivePolicy();
  return claimService.submit(makeDraft(policy.id), customerActor, "0xsubmit");
}

function auditFor(claimId: string, eventName: string) {
  return db.audit.some((event) => event.claimId === claimId && event.eventName === eventName);
}

describe("claimService", () => {
  beforeEach(() => resetTestState());

  it("runs the happy path from submitted through paid with audit events and a payout", async () => {
    const draft = makeDraft(firstActivePolicy().id);
    const submitted = await claimService.submit(draft, customerActor, "0xsubmit");
    expect(submitted.status).toBe("submitted");
    expect(submitted.documents).toHaveLength(2);

    const assigned = await claimService.assign(submitted.id, verifierActor);
    expect(assigned.status).toBe("under_verification");
    await verifyAllDocuments(submitted.id);

    const verified = await claimService.verify(submitted.id, makeVerificationInput(), "0xverify");
    expect(verified.status).toBe("verified");
    expect(verified.verifierReport?.recommendation).toBe("approve");
    expect(verified.documents.every((doc) => doc.verifiedOnChain)).toBe(true);

    const approved = await claimService.decide(
      submitted.id,
      "approved",
      "Covered loss confirmed by the verifier.",
      insurerActor,
      "0xapprove",
    );
    expect(approved.status).toBe("approved");
    const payout = db.payouts.find((item) => item.claimId === submitted.id);
    expect(payout).toMatchObject({ status: "pending", amount: draft.amount });

    const paid = await claimService.settle(submitted.id, insurerActor, "0xsettle");
    expect(paid.status).toBe("paid");
    expect(payout).toMatchObject({ status: "paid", txHash: "0xsettle" });
    expect(paid.timeline.map((step) => step.status)).toEqual([
      "submitted",
      "under_verification",
      "verified",
      "approved",
      "paid",
    ]);

    for (const event of [
      "ClaimSubmitted",
      "ClaimAssigned",
      "EvidenceVerified",
      "ClaimApproved",
      "PayoutSettled",
    ]) {
      expect(auditFor(submitted.id, event)).toBe(true);
    }
  });

  it("blocks verification and invalid status transitions with ServiceError", async () => {
    const claim = await submittedClaim();

    await expect(claimService.verify(claim.id, makeVerificationInput())).rejects.toMatchObject({
      name: "ServiceError",
      code: "INVALID_STATUS",
    });
    await expect(
      claimService.decide(claim.id, "approved", "Too early.", insurerActor),
    ).rejects.toBeInstanceOf(ServiceError);
    await expect(claimService.settle(claim.id, insurerActor)).rejects.toMatchObject({
      code: "INVALID_STATUS",
    });

    await claimService.assign(claim.id, verifierActor);
    await expect(claimService.assign(claim.id, verifierActor)).rejects.toMatchObject({
      code: "INVALID_STATUS",
    });
  });

  it("requires every document when strict verification is enabled", async () => {
    const claim = await submittedClaim();
    await claimService.assign(claim.id, verifierActor);

    await expect(claimService.verify(claim.id, makeVerificationInput())).rejects.toMatchObject({
      code: "DOCUMENTS_NOT_VERIFIED",
    });
    expect((await claimService.getById(claim.id)).status).toBe("under_verification");
    expect(auditFor(claim.id, "EvidenceVerified")).toBe(false);

    await claimService.markDocumentVerified(claim.id, claim.documents[0].id, true);
    await expect(claimService.verify(claim.id, makeVerificationInput())).rejects.toMatchObject({
      code: "DOCUMENTS_NOT_VERIFIED",
    });

    await verifyAllDocuments(claim.id);
    expect((await claimService.verify(claim.id, makeVerificationInput())).status).toBe("verified");
  });

  it("supports reject and info_requested paths", async () => {
    const rejectedClaim = await submittedClaim();
    await claimService.assign(rejectedClaim.id, verifierActor);
    await verifyAllDocuments(rejectedClaim.id);
    const flagged = await claimService.verify(
      rejectedClaim.id,
      makeVerificationInput("reject"),
      "0xverify-reject",
    );
    expect(flagged.status).toBe("verified");
    expect(flagged.verifierReport?.recommendation).toBe("reject");

    const rejected = await claimService.decide(
      rejectedClaim.id,
      "rejected",
      "Evidence does not match the policy.",
      insurerActor,
    );
    expect(rejected.status).toBe("rejected");
    expect(rejected.decisionReason).toBe("Evidence does not match the policy.");
    expect(auditFor(rejectedClaim.id, "ClaimRejected")).toBe(true);
    expect(db.payouts.some((item) => item.claimId === rejectedClaim.id)).toBe(false);

    const infoClaim = await submittedClaim();
    await claimService.assign(infoClaim.id, verifierActor);
    const flaggedInfo = await claimService.flag(
      infoClaim.id,
      "Upload the missing invoice.",
      verifierActor,
    );
    expect(flaggedInfo.status).toBe("info_requested");
    expect(flaggedInfo.infoRequest).toBe("Upload the missing invoice.");
    expect(auditFor(infoClaim.id, "InfoRequested")).toBe(true);
  });

  it("filters and sorts claims by status, type, search and customer", async () => {
    resetTestState();
    const paid = db.claims.find((claim) => claim.status === "paid");
    const approved = db.claims.find((claim) => claim.status === "approved");
    const rejected = db.claims.find((claim) => claim.status === "rejected");
    const submitted = db.claims.find((claim) => claim.status === "submitted");
    if (!paid || !approved || !rejected || !submitted) throw new Error("Seed data is incomplete");

    paid.amount = 100;
    paid.fraudScore = 10;
    paid.customerId = "usr_002";
    approved.amount = 200;
    approved.fraudScore = 20;
    approved.customerId = "usr_002";
    rejected.amount = 50;
    rejected.fraudScore = 60;
    rejected.customerId = "usr_002";
    submitted.amount = 50;
    submitted.fraudScore = 30;
    submitted.customerId = "usr_001";
    db.claims = [paid, approved, rejected, submitted];

    expect(await claimService.list({ status: "paid" })).toEqual([paid]);
    expect(
      (await claimService.list({ type: paid.policyType })).every(
        (c) => c.policyType === paid.policyType,
      ),
    ).toBe(true);
    expect(await claimService.list({ search: paid.claimNumber.toLowerCase() })).toEqual([paid]);
    expect((await claimService.list({ sort: "amount_desc" }))[0].amount).toBe(200);
    expect((await claimService.list({ sort: "amount_asc" }))[0].amount).toBe(50);
    expect(await claimService.listByCustomer("usr_001")).toEqual([submitted]);
  });

  it("computes stats from the current claim set", async () => {
    resetTestState();
    const paid = db.claims.find((claim) => claim.status === "paid");
    const approved = db.claims.find((claim) => claim.status === "approved");
    const rejected = db.claims.find((claim) => claim.status === "rejected");
    const submitted = db.claims.find((claim) => claim.status === "submitted");
    if (!paid || !approved || !rejected || !submitted) throw new Error("Seed data is incomplete");

    Object.assign(paid, { amount: 100, fraudScore: 10, settlementDays: 4 });
    Object.assign(approved, { amount: 200, fraudScore: 20 });
    Object.assign(rejected, { amount: 50, fraudScore: 60 });
    Object.assign(submitted, { amount: 50, fraudScore: 30 });
    db.claims = [paid, approved, rejected, submitted];

    expect(await claimService.stats()).toMatchObject({
      total: 4,
      totalClaimed: 400,
      totalPaid: 100,
      totalPending: 250,
      approvalRate: 67,
      averageSettlementDays: 4,
      averageFraudScore: 30,
    });
  });

  it("creates status notifications only when customer notifications are enabled", async () => {
    const before = db.notifications.length;
    const claim = await submittedClaim();
    expect(db.notifications.length).toBe(before + 1);

    const notificationsAfterSubmit = db.notifications.length;
    useDisabledNotifications();
    await claimService.assign(claim.id, verifierActor);
    expect(db.notifications.length).toBe(notificationsAfterSubmit);

    useEnabledNotifications();
    await verifyAllDocuments(claim.id);
    await claimService.verify(claim.id, makeVerificationInput(), "0xverify");
    expect(db.notifications.length).toBe(notificationsAfterSubmit + 1);
    expect(db.notifications[0]).toMatchObject({ customerId: claim.customerId, read: false });
  });
});

function useDisabledNotifications() {
  useUIStore.getState().saveSettings({
    ...useUIStore.getState().settings,
    autoNotifyCustomers: false,
  });
}

function useEnabledNotifications() {
  useUIStore.getState().saveSettings({
    ...useUIStore.getState().settings,
    autoNotifyCustomers: true,
  });
}
