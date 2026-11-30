import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/services/base", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/base")>();
  return {
    ...actual,
    delay: async () => undefined,
    respond: async <T>(producer: () => T | Promise<T>): Promise<Awaited<T>> => await producer(),
  };
});

import { auditService } from "@/services/auditService";
import { claimService } from "@/services/claimService";
import { policyService } from "@/services/policyService";
import { userService } from "@/services/userService";
import { db } from "@/lib/mock";
import type { PolicyDraft } from "@/types";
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

const policyDraft: PolicyDraft = {
  customerId: "usr_001",
  type: "vehicle",
  coverageAmount: 50_000,
  premium: 1_200,
  deductible: 500,
  startDate: "2026-01-01T00:00:00.000Z",
  endDate: "2027-01-01T00:00:00.000Z",
  assetDescription: "Test vehicle for policy service coverage",
};

describe("policyService", () => {
  beforeEach(() => resetTestState());

  it("creates, lists and updates a policy", async () => {
    const total = db.policies.length;
    const created = await policyService.create(policyDraft);

    expect(created).toMatchObject({
      customerId: "usr_001",
      status: "pending",
      type: "vehicle",
      assetDescription: policyDraft.assetDescription,
    });
    expect(db.policies).toHaveLength(total + 1);
    expect(db.policies[0].id).toBe(created.id);

    const found = await policyService.list({ type: "vehicle", search: created.policyNumber });
    expect(found.map((policy) => policy.id)).toContain(created.id);
    expect(await policyService.getById(created.id)).toMatchObject({ id: created.id });
    expect(await policyService.listByCustomer("usr_001")).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: created.id })]),
    );

    const updated = await policyService.updateStatus(created.id, "active");
    expect(updated.status).toBe("active");
    expect((await policyService.stats()).active).toBeGreaterThan(0);
  });
});

describe("userService", () => {
  beforeEach(() => resetTestState());

  it("lists, filters and updates users", async () => {
    const user = db.users.find((item) => item.role === "customer");
    if (!user) throw new Error("Seed data has no customer");

    expect(await userService.representative("insurer")).toMatchObject({ role: "insurer" });
    expect(
      (await userService.listByRole("verifier")).every((item) => item.role === "verifier"),
    ).toBe(true);
    expect((await userService.list({ search: user.email })).map((item) => item.id)).toContain(
      user.id,
    );

    const withRole = await userService.updateRole(user.id, "admin");
    expect(withRole.role).toBe("admin");
    const withStatus = await userService.setStatus(user.id, "suspended");
    expect(withStatus.status).toBe("suspended");

    const stats = await userService.stats();
    expect(stats.byRole).toMatchObject({ customer: 6, verifier: 3, insurer: 2, admin: 3 });
    expect(stats.active).toBe(13);
  });
});

describe("auditService", () => {
  beforeEach(() => resetTestState());

  it("records claim lifecycle events and exposes them through filters and stats", async () => {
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
      "Approved after evidence verification.",
      insurerActor,
      "0xapprove",
    );
    await claimService.settle(claim.id, insurerActor, "0xsettle");

    const events = await auditService.list({ claimId: claim.id });
    expect(events.map((event) => event.eventName)).toEqual([
      "PayoutSettled",
      "ClaimApproved",
      "EvidenceVerified",
      "ClaimAssigned",
      "ClaimSubmitted",
    ]);
    expect(events.every((event) => event.status === "confirmed")).toBe(true);

    const submitted = await auditService.list({ claimId: claim.id, eventName: "ClaimSubmitted" });
    expect(submitted).toHaveLength(1);
    expect(await auditService.list({ search: submitted[0].txHash })).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: submitted[0].id })]),
    );

    const stats = await auditService.stats();
    expect(stats.totalEvents).toBe(db.audit.length);
    expect(stats.confirmed).toBe(db.audit.length);
    expect(await auditService.eventNames()).toEqual(
      expect.arrayContaining(["ClaimSubmitted", "PayoutSettled"]),
    );
  });
});
