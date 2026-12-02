import { describe, expect, it } from "vitest";
import {
  assertPolicyStatusTransition,
  availablePolicyStatusActions,
  mapPolicyWriteError,
  policyStatusActionLabel,
  policyWriteMethod,
  policyWriteRoleError,
} from "@/lib/chain/policyWriteRules";

const NOW = Date.UTC(2026, 0, 1);
const FUTURE = new Date(Date.UTC(2027, 0, 1)).toISOString();
const PAST = new Date(Date.UTC(2025, 0, 1)).toISOString();

describe("policyWriteRules", () => {
  it("maps UI statuses to the correct contract method", () => {
    expect(policyWriteMethod("pending")).toBe("suspendPolicy");
    expect(policyWriteMethod("active")).toBe("reactivatePolicy");
    expect(policyWriteMethod("lapsed")).toBe("cancelPolicy");
    expect(policyWriteMethod("expired")).toBe("markExpired");
    expect(policyStatusActionLabel("pending")).toBe("suspend");
    expect(policyStatusActionLabel("active")).toBe("reactivate");
    expect(policyStatusActionLabel("lapsed")).toBe("cancel");
    expect(policyStatusActionLabel("expired")).toBe("mark expired");
  });

  it("only offers transitions the contract can accept", () => {
    expect(availablePolicyStatusActions("active", FUTURE, NOW)).toEqual(["pending", "lapsed"]);
    expect(availablePolicyStatusActions("pending", FUTURE, NOW)).toEqual(["active", "lapsed"]);
    expect(availablePolicyStatusActions("active", PAST, NOW)).toEqual(["expired"]);
    expect(availablePolicyStatusActions("pending", PAST, NOW)).toEqual(["expired"]);
    expect(availablePolicyStatusActions("lapsed", FUTURE, NOW)).toEqual([]);
    expect(availablePolicyStatusActions("expired", PAST, NOW)).toEqual([]);
  });

  it("throws friendly messages for rejected transitions", () => {
    expect(() => assertPolicyStatusTransition("pending", "pending", FUTURE, NOW)).toThrow(
      "This policy is already pending.",
    );
    expect(() => assertPolicyStatusTransition("pending", "pending", FUTURE, NOW)).toThrow(
      expect.objectContaining({ code: "INVALID_STATUS" }),
    );
    expect(() => assertPolicyStatusTransition("pending", "expired", FUTURE, NOW)).toThrow(
      "The policy can only be marked expired after its end date.",
    );
    expect(() => assertPolicyStatusTransition("pending", "active", PAST, NOW)).toThrow(
      "An expired policy cannot be reactivated.",
    );
    expect(() => assertPolicyStatusTransition("expired", "lapsed", FUTURE, NOW)).toThrow(
      "A cancelled or expired policy cannot be cancelled.",
    );
  });

  it("gates issue/status writes by signer role", () => {
    expect(policyWriteRoleError("insurer", "issue")).toBeNull();
    expect(policyWriteRoleError("customer", "issue")?.message).toBe(
      "Connect as Insurer to issue policies.",
    );
    expect(policyWriteRoleError("verifier", "issue")?.code).toBe("UNAUTHORIZED");
    expect(policyWriteRoleError("admin", "status")).toBeNull();
    expect(policyWriteRoleError("customer", "status")?.message).toBe(
      "Connect as Insurer to change policy status.",
    );
  });

  it("maps write reverts through the 6C mapper", () => {
    const wrongRole = mapPolicyWriteError(
      {
        shortMessage: "execution reverted: custom error 'CallerNotInsurer()'",
        info: { error: { name: "CallerNotInsurer" } },
      },
      "issue",
    );
    expect(wrongRole.code).toBe("UNAUTHORIZED");
    expect(wrongRole.message).toBe("Connect as Insurer to issue policies.");

    const notExpired = mapPolicyWriteError({
      shortMessage: "execution reverted: custom error 'PolicyNotExpired(uint256)'",
      info: { error: { name: "PolicyNotExpired" } },
    });
    expect(notExpired.code).toBe("INVALID_STATUS");
    expect(notExpired.message).toBe("The policy cannot be marked expired before its end date.");

    const invalidTransition = mapPolicyWriteError({
      reason: "execution reverted: InvalidStatusTransition",
    });
    expect(invalidTransition.code).toBe("INVALID_STATUS");
    expect(invalidTransition.message).toBe("This action is not valid for the current status.");

    const network = mapPolicyWriteError(new Error("could not detect network"));
    expect(network.code).toBe("NETWORK_ERROR");
    expect(network.message).toContain("npm run chain:up");
  });
});
