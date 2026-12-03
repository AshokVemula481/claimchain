import { describe, expect, it } from "vitest";
import {
  assertClaimActionStatus,
  availableClaimActions,
  claimWriteMethod,
  claimWriteMethodForStatus,
  claimWriteRoleError,
  mapClaimWriteError,
} from "@/lib/chain/claimWriteRules";

describe("claimWriteRules", () => {
  it("maps actions and roles to the correct contract method", () => {
    expect(claimWriteMethod("submit", "customer")).toBe("submitClaim");
    expect(claimWriteMethod("assign", "verifier")).toBe("claimForVerification");
    expect(claimWriteMethod("assign", "insurer")).toBe("assignVerifier");
    expect(claimWriteMethod("assign", "admin")).toBe("assignVerifier");
    expect(claimWriteMethod("verify", "verifier")).toBe("verifyClaim");
    expect(claimWriteMethod("flag", "verifier")).toBe("flagClaim");
    expect(claimWriteMethod("request_info", "insurer")).toBe("requestInfo");
    expect(claimWriteMethod("respond_info", "customer")).toBe("respondToInfo");
    expect(claimWriteMethod("approve", "insurer")).toBe("approveClaim");
    expect(claimWriteMethod("reject", "admin")).toBe("rejectClaim");
    expect(claimWriteMethod("mark_document", "verifier")).toBeNull();
  });

  it("offers only actions allowed by claim status and role", () => {
    expect(availableClaimActions("submitted", "verifier")).toEqual(["assign"]);
    expect(availableClaimActions("submitted", "insurer")).toEqual(["assign"]);
    expect(availableClaimActions("submitted", "customer")).toEqual([]);
    expect(availableClaimActions("under_verification", "verifier")).toEqual([
      "verify",
      "flag",
      "request_info",
    ]);
    expect(availableClaimActions("under_verification", "insurer")).toEqual(["request_info"]);
    expect(availableClaimActions("info_requested", "customer")).toEqual(["respond_info"]);
    expect(availableClaimActions("info_requested", "verifier")).toEqual([]);
    expect(availableClaimActions("verified", "insurer")).toEqual([
      "approve",
      "reject",
      "request_info",
    ]);
    expect(availableClaimActions("verified", "verifier")).toEqual([]);
    expect(availableClaimActions("approved", "insurer")).toEqual([]);
    expect(availableClaimActions("rejected", "admin")).toEqual([]);
  });

  it("dispatches by both status and role", () => {
    expect(claimWriteMethodForStatus("submitted", "verifier", "assign")).toBe(
      "claimForVerification",
    );
    expect(claimWriteMethodForStatus("submitted", "insurer", "assign")).toBe("assignVerifier");
    expect(claimWriteMethodForStatus("under_verification", "insurer", "verify")).toBeNull();
    expect(claimWriteMethodForStatus("verified", "admin", "approve")).toBe("approveClaim");
    expect(claimWriteMethodForStatus("info_requested", "customer", "respond_info")).toBe(
      "respondToInfo",
    );
  });

  it("gates writes by signer role with friendly errors", () => {
    expect(claimWriteRoleError("customer", "submit")).toBeNull();
    expect(claimWriteRoleError("customer", "assign")?.code).toBe("UNAUTHORIZED");
    expect(claimWriteRoleError("customer", "assign")?.message).toBe(
      "Only a verifier, insurer or admin can assign this claim.",
    );
    expect(claimWriteRoleError("verifier", "approve")?.message).toBe(
      "Connect as Insurer to decide claims.",
    );
    expect(claimWriteRoleError("insurer", "respond_info")?.message).toBe(
      "Connect as the Claimant to respond to this information request.",
    );
    expect(claimWriteRoleError(null, "verify")?.code).toBe("UNAUTHORIZED");
  });

  it("rejects actions against the wrong claim status", () => {
    expect(() => assertClaimActionStatus("submitted", "assign")).not.toThrow();
    expect(() => assertClaimActionStatus("under_verification", "verify")).not.toThrow();
    expect(() => assertClaimActionStatus("under_verification", "flag")).not.toThrow();
    expect(() => assertClaimActionStatus("info_requested", "respond_info")).not.toThrow();
    expect(() => assertClaimActionStatus("verified", "approve")).not.toThrow();
    expect(() => assertClaimActionStatus("verified", "reject")).not.toThrow();
    expect(() => assertClaimActionStatus("verified", "request_info")).not.toThrow();
    expect(() => assertClaimActionStatus("under_verification", "approve")).toThrow(
      "Only verified claims can be approved.",
    );
    expect(() => assertClaimActionStatus("info_requested", "verify")).toThrow(
      "Only claims under verification can be verified.",
    );
  });

  it("maps claim reverts through the shared chain error mapper", () => {
    const duplicate = mapClaimWriteError({
      shortMessage: "execution reverted: custom error 'DuplicateDocument()'",
      info: { error: { name: "DuplicateDocument" } },
    });
    expect(duplicate.code).toBe("DUPLICATE_DOCUMENT");
    expect(duplicate.message).toContain("already used");

    const coverage = mapClaimWriteError({
      shortMessage: "execution reverted: custom error 'CoverageExceeded(uint256,uint256)'",
      info: { error: { name: "CoverageExceeded" } },
    });
    expect(coverage.code).toBe("INVALID_INPUT");
    expect(coverage.message).toContain("remaining cover");

    const period = mapClaimWriteError({
      reason: "execution reverted: ClaimSubmissionOutsidePolicyPeriod",
    });
    expect(period.code).toBe("INVALID_STATUS");
    expect(period.message).toContain("outside the policy cover period");

    const wrongRole = mapClaimWriteError({
      reason: "execution reverted: CallerNotAssignedVerifier",
    });
    expect(wrongRole.code).toBe("UNAUTHORIZED");
    expect(wrongRole.message).toBe("Only the assigned verifier can perform this action.");
  });
});
