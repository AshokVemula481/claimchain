import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

vi.mock("@/services/base", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/base")>();
  return {
    ...actual,
    delay: async () => undefined,
    respond: async <T,>(producer: () => T | Promise<T>): Promise<Awaited<T>> => await producer(),
  };
});

vi.mock("@/services", () => ({
  claimService: {
    stats: vi.fn(async () => ({
      total: 12,
      statusCounts: {},
      totalClaimed: 1000,
      totalPaid: 500,
      totalPending: 250,
      approvalRate: 80,
      averageSettlementDays: 4,
      averageFraudScore: 20,
    })),
  },
  policyService: {
    stats: vi.fn(async () => ({ total: 5, active: 4, totalCoverage: 9000 })),
  },
}));

import { StatsStrip } from "@/components/marketing/stats-strip";
import { claimService } from "@/services/claimService";
import { db, resetDb } from "@/lib/mock";
import {
  customerActor,
  firstActivePolicy,
  makeDraft,
  makeVerificationInput,
  resetTestState,
  verifierActor,
  verifyAllDocuments,
} from "../services/test-utils";

const STORAGE_KEY = "claimchain-demo-db";

function readStoredDb(): { version?: unknown; data?: unknown } {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) throw new Error("Stored demo DB is missing");
  return JSON.parse(raw) as { version?: unknown; data?: unknown };
}

async function submittedClaim() {
  return claimService.submit(makeDraft(firstActivePolicy().id), customerActor, "0xsubmit");
}

describe("strictDocumentVerification", () => {
  beforeEach(() => resetTestState({ strictDocumentVerification: true }));

  it("blocks verification while any document is unverified and allows it once all are verified", async () => {
    const claim = await submittedClaim();
    await claimService.assign(claim.id, verifierActor);

    await expect(claimService.verify(claim.id, makeVerificationInput())).rejects.toMatchObject({
      code: "DOCUMENTS_NOT_VERIFIED",
    });
    expect((await claimService.getById(claim.id)).status).toBe("under_verification");

    await claimService.markDocumentVerified(claim.id, claim.documents[0].id, true);
    await expect(claimService.verify(claim.id, makeVerificationInput())).rejects.toMatchObject({
      code: "DOCUMENTS_NOT_VERIFIED",
    });

    await verifyAllDocuments(claim.id);
    const verified = await claimService.verify(claim.id, makeVerificationInput());
    expect(verified.status).toBe("verified");
    expect(verified.documents.every((document) => document.verifiedOnChain)).toBe(true);
  });
});

describe("autoNotifyCustomers", () => {
  it("creates a customer notification on status change when enabled", async () => {
    resetTestState({ autoNotifyCustomers: true });
    const before = db.notifications.length;
    const claim = await submittedClaim();
    expect(db.notifications).toHaveLength(before + 1);

    const afterSubmit = db.notifications.length;
    await claimService.assign(claim.id, verifierActor);
    expect(db.notifications).toHaveLength(afterSubmit + 1);
    expect(db.notifications[0]).toMatchObject({
      customerId: claim.customerId,
      title: "Verification started",
      read: false,
    });
  });

  it("does not create a customer notification on status change when disabled", async () => {
    resetTestState({ autoNotifyCustomers: false });
    const before = db.notifications.length;
    const claim = await submittedClaim();
    expect(db.notifications).toHaveLength(before);

    await claimService.assign(claim.id, verifierActor);
    expect(db.notifications).toHaveLength(before);
    expect(
      db.notifications.some(
        (notification) =>
          notification.customerId === claim.customerId &&
          notification.title === "Verification started",
      ),
    ).toBe(false);
  });
});

describe("publicAnalytics", () => {
  it("shows the Hidden by admin state on the stats strip when disabled", async () => {
    resetTestState({ publicAnalytics: false });
    await act(async () => {
      render(<StatsStrip />);
    });
    expect(screen.getByText("Hidden by admin")).toBeInTheDocument();
  });
});

describe("demo data persistence", () => {
  it("restores the seed and its persisted snapshot on reset", async () => {
    resetTestState();
    const seed = JSON.parse(JSON.stringify(db)) as typeof db;

    const claim = await submittedClaim();
    expect(db.claims.some((item) => item.id === claim.id)).toBe(true);
    expect(db.claims).not.toEqual(seed.claims);
    expect(readStoredDb().data).not.toEqual(seed);

    resetDb();
    expect(db).toEqual(seed);
    expect(readStoredDb().data).toEqual(seed);
  });

  it("falls back to the seed when stored data is corrupt", async () => {
    window.localStorage.setItem(STORAGE_KEY, "{not json");
    vi.resetModules();

    const { db: loaded, resetDb: resetLoaded } = await import("@/lib/mock/db");
    expect(loaded.claims.length).toBeGreaterThan(0);
    expect(() => resetLoaded()).not.toThrow();
  });

  it("falls back to the seed when the stored version is old", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 0,
        data: { users: [], policies: [], claims: [], audit: [], notifications: [], payouts: [] },
      }),
    );
    vi.resetModules();

    const { db: loaded } = await import("@/lib/mock/db");
    expect(loaded.claims.length).toBeGreaterThan(0);
    expect(loaded.claims).not.toEqual([]);
  });
});
