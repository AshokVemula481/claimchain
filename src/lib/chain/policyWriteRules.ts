import type { PolicyStatus, Role } from "@/types";
import { ServiceError } from "@/services/base";
import { mapChainError } from "./errors";

export const POLICY_STATUS_WRITE_METHOD = {
  active: "reactivatePolicy",
  pending: "suspendPolicy",
  lapsed: "cancelPolicy",
  expired: "markExpired",
} as const;

export type PolicyStatusWriteMethod =
  (typeof POLICY_STATUS_WRITE_METHOD)[keyof typeof POLICY_STATUS_WRITE_METHOD];

export const POLICY_STATUS_WRITE_ACTION = {
  active: "reactivate",
  pending: "suspend",
  lapsed: "cancel",
  expired: "mark expired",
} as const;

export type PolicyWriteAction = "issue" | "status";

const ROLE_ERRORS: Record<PolicyWriteAction, string> = {
  issue: "Connect as Insurer to issue policies.",
  status: "Connect as Insurer to change policy status.",
};

export function policyWriteMethod(status: PolicyStatus): PolicyStatusWriteMethod {
  return POLICY_STATUS_WRITE_METHOD[status];
}

export function policyStatusActionLabel(status: PolicyStatus): string {
  return POLICY_STATUS_WRITE_ACTION[status];
}

export function canWritePolicyStatus(
  current: PolicyStatus,
  next: PolicyStatus,
  endDate: string | number,
  nowMs = Date.now(),
): boolean {
  return availablePolicyStatusActions(current, endDate, nowMs).includes(next);
}

export function availablePolicyStatusActions(
  current: PolicyStatus,
  endDate: string | number,
  nowMs = Date.now(),
): PolicyStatus[] {
  const end = typeof endDate === "number" ? endDate : new Date(endDate).getTime();
  const ended = Number.isFinite(end) && end <= nowMs;

  if (ended) {
    return current === "active" || current === "pending" ? ["expired"] : [];
  }

  if (current === "active") return ["pending", "lapsed"];
  if (current === "pending") return ["active", "lapsed"];
  return [];
}

export function assertPolicyStatusTransition(
  current: PolicyStatus,
  next: PolicyStatus,
  endDate: string | number,
  nowMs = Date.now(),
): void {
  if (current === next) {
    throw new ServiceError(`This policy is already ${current}.`, "INVALID_STATUS");
  }
  if (canWritePolicyStatus(current, next, endDate, nowMs)) return;

  const end = typeof endDate === "number" ? endDate : new Date(endDate).getTime();
  const ended = Number.isFinite(end) && end <= nowMs;

  if (next === "pending") {
    throw new ServiceError("Only an active policy can be suspended.", "INVALID_STATUS");
  }
  if (next === "active") {
    throw new ServiceError(
      ended
        ? "An expired policy cannot be reactivated."
        : "Only a suspended policy can be reactivated.",
      "INVALID_STATUS",
    );
  }
  if (next === "lapsed") {
    throw new ServiceError("A cancelled or expired policy cannot be cancelled.", "INVALID_STATUS");
  }
  if (next === "expired") {
    throw new ServiceError(
      ended
        ? "A cancelled or expired policy cannot be marked expired."
        : "The policy can only be marked expired after its end date.",
      "INVALID_STATUS",
    );
  }
  throw new ServiceError("This status change is not valid for the policy.", "INVALID_STATUS");
}

export function policyWriteRoleError(
  actualRole: Role | null | undefined,
  action: PolicyWriteAction,
): ServiceError | null {
  const allowed: Role[] = action === "issue" ? ["insurer"] : ["insurer", "admin"];
  if (actualRole && allowed.includes(actualRole)) return null;
  return new ServiceError(ROLE_ERRORS[action], "UNAUTHORIZED");
}

/**
 * Pure wrapper around the 6C mapper. Kept separate so tests can cover write
 * revert rendering without a provider or network.
 */
export function mapPolicyWriteError(
  error: unknown,
  action: PolicyWriteAction = "status",
): ServiceError {
  const mapped = mapChainError(error);
  if (mapped.code === "UNAUTHORIZED") {
    return new ServiceError(ROLE_ERRORS[action], "UNAUTHORIZED");
  }
  return mapped;
}
