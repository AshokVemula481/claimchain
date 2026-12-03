import type { ClaimStatus, Role } from "@/types";
import { ServiceError } from "@/services/base";
import { mapChainError } from "./errors";

export type ClaimWriteAction =
  | "submit"
  | "assign"
  | "verify"
  | "flag"
  | "request_info"
  | "respond_info"
  | "approve"
  | "reject"
  | "mark_document";

export type ClaimWriteMethod =
  | "submitClaim"
  | "claimForVerification"
  | "assignVerifier"
  | "verifyClaim"
  | "flagClaim"
  | "requestInfo"
  | "respondToInfo"
  | "approveClaim"
  | "rejectClaim";

const ROLE_ERRORS: Record<ClaimWriteAction, string> = {
  submit: "Connect as Customer to submit a claim.",
  assign: "Only a verifier, insurer or admin can assign this claim.",
  verify: "Connect as the assigned Verifier to verify claims.",
  flag: "Connect as the assigned Verifier to flag claims.",
  request_info: "Only the assigned verifier, insurer or admin can request information.",
  respond_info: "Connect as the Claimant to respond to this information request.",
  approve: "Connect as Insurer to decide claims.",
  reject: "Connect as Insurer to decide claims.",
  mark_document: "Connect as the assigned Verifier to check documents.",
};

const ROLE_ACTIONS: Record<ClaimWriteAction, Role[]> = {
  submit: ["customer"],
  assign: ["verifier", "insurer", "admin"],
  verify: ["verifier"],
  flag: ["verifier"],
  request_info: ["verifier", "insurer", "admin"],
  respond_info: ["customer"],
  approve: ["insurer", "admin"],
  reject: ["insurer", "admin"],
  mark_document: ["verifier"],
};

export function claimWriteMethod(
  action: ClaimWriteAction,
  role: Role | null | undefined,
): ClaimWriteMethod | null {
  switch (action) {
    case "submit":
      return "submitClaim";
    case "assign":
      return role === "verifier" ? "claimForVerification" : "assignVerifier";
    case "verify":
      return "verifyClaim";
    case "flag":
      return "flagClaim";
    case "request_info":
      return "requestInfo";
    case "respond_info":
      return "respondToInfo";
    case "approve":
      return "approveClaim";
    case "reject":
      return "rejectClaim";
    case "mark_document":
      return null;
  }
}

export function availableClaimActions(
  status: ClaimStatus,
  role: Role | null | undefined,
): ClaimWriteAction[] {
  switch (status) {
    case "submitted":
      return role === "verifier" || role === "insurer" || role === "admin" ? ["assign"] : [];
    case "under_verification":
      if (role === "verifier") return ["verify", "flag", "request_info"];
      if (role === "insurer" || role === "admin") return ["request_info"];
      return [];
    case "info_requested":
      return role === "customer" ? ["respond_info"] : [];
    case "verified":
      return role === "insurer" || role === "admin"
        ? ["approve", "reject", "request_info"]
        : [];
    default:
      return [];
  }
}

export function canClaimAction(
  status: ClaimStatus,
  role: Role | null | undefined,
  action: ClaimWriteAction,
): boolean {
  return availableClaimActions(status, role).includes(action);
}

export function claimWriteMethodForStatus(
  status: ClaimStatus,
  role: Role | null | undefined,
  action: ClaimWriteAction,
): ClaimWriteMethod | null {
  if (!canClaimAction(status, role, action)) return null;
  return claimWriteMethod(action, role);
}

export function claimWriteRoleError(
  actualRole: Role | null | undefined,
  action: ClaimWriteAction,
): ServiceError | null {
  if (actualRole && ROLE_ACTIONS[action].includes(actualRole)) return null;
  return new ServiceError(ROLE_ERRORS[action], "UNAUTHORIZED");
}

const STATUS_ERRORS: Record<ClaimWriteAction, string> = {
  submit: "This policy cannot accept a new claim.",
  assign: "Only submitted claims can be assigned for verification.",
  verify: "Only claims under verification can be verified.",
  flag: "Only claims under verification can be flagged.",
  request_info: "Information can only be requested for claims under verification or verified claims.",
  respond_info: "This claim is not awaiting additional information.",
  approve: "Only verified claims can be approved.",
  reject: "Only verified claims can be rejected.",
  mark_document: "Only claims under verification can have documents checked.",
};

export function assertClaimActionStatus(
  status: ClaimStatus,
  action: ClaimWriteAction,
): void {
  if (availableClaimActions(status, "admin").includes(action)) return;
  if (action === "submit" && status === "submitted") return;
  if (action === "mark_document" && status === "under_verification") return;
  if (
    (action === "verify" || action === "flag") &&
    status === "under_verification"
  ) {
    return;
  }
  if (action === "request_info" && (status === "under_verification" || status === "verified")) {
    return;
  }
  if (action === "respond_info" && status === "info_requested") return;
  if ((action === "approve" || action === "reject") && status === "verified") return;
  throw new ServiceError(STATUS_ERRORS[action], "INVALID_STATUS");
}

export function mapClaimWriteError(error: unknown): ServiceError {
  return mapChainError(error);
}
