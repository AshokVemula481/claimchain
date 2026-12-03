import { ServiceError } from "@/services/base";

const FRIENDLY_MESSAGES: Record<string, string> = {
  DuplicateDocument: "This document was already used in another claim.",
  DuplicateDocumentInCall: "The same document was attached more than once.",
  ClaimNotFound: "That claim does not exist on-chain.",
  PolicyNotFound: "That policy does not exist on-chain.",
  InvalidStatusTransition: "This action is not valid for the current status.",
  CallerNotAdmin: "Only an admin can perform this action.",
  CallerNotInsurer: "Only an authorised insurer can perform this action.",
  CallerNotIssuerOrAdmin: "Only the issuing insurer or an admin can change this policy.",
  CallerNotClaimant: "Only the claimant can perform this action.",
  CallerNotHolder: "Only the policy holder can perform this action.",
  CallerNotVerifier: "Only an authorised verifier can perform this action.",
  CallerNotAssignedVerifier: "Only the assigned verifier can perform this action.",
  CallerNotAuthorizedForInfoRequest: "You are not authorised to request more information.",
  CallerNotInsurerOrAdmin: "Only an insurer or admin can perform this action.",
  AccessControlUnauthorizedAccount: "This account does not have permission for that action.",
  VerifierRoleRequired: "Only an authorised verifier can perform this action.",
  PolicyNotExpired: "The policy cannot be marked expired before its end date.",
  InvalidPolicyPeriod: "The policy end date must be after its start date.",
  ZeroCoverageAmount: "The coverage amount must be greater than zero.",
  ZeroTermsHash: "The policy terms could not be hashed. Please try again.",
  ConflictOfInterest: "The claimant cannot act as the verifier for their own claim.",
  PolicyInactive: "The policy is not active for this action.",
  PolicyEnded: "The policy cover period has ended.",
  PolicyAlreadyEnded: "The policy cover period has already ended.",
  ClaimSubmissionOutsidePolicyPeriod: "The claim falls outside the policy cover period.",
  CoverageExceeded: "The claimed amount exceeds the policy's remaining cover.",
  ApprovedAmountExceedsClaim: "The approved amount cannot exceed the claimed amount.",
  InsufficientInsurerBalance: "The insurer does not have enough funds in the payout vault.",
  InsufficientVaultLiquidity: "The payout vault does not have enough liquidity to settle.",
  EnforcedPause: "This contract is currently paused.",
  ExpectedPause: "This contract is not paused.",
  UnsupportedToken: "The payout vault does not support this token.",
  InvalidConfidence: "Verifier confidence must be between 0 and 100.",
  InvalidDocumentCount: "A claim must include between 1 and the maximum number of documents.",
  TotalDocumentsExceeded: "This claim has reached the maximum number of documents.",
  ZeroAmount: "The amount must be greater than zero.",
  ZeroClaimedAmount: "The claimed amount must be greater than zero.",
  ZeroApprovedAmount: "The approved amount must be greater than zero.",
  ZeroIncidentHash: "The incident details could not be hashed. Please try again.",
  ZeroDocumentHash: "A document could not be hashed. Please try again.",
  ZeroReportHash: "The verifier report could not be hashed. Please try again.",
  ZeroNoteHash: "The information request could not be hashed. Please try again.",
  ZeroReasonHash: "The decision reason could not be hashed. Please try again.",
  ZeroRecipient: "A recipient address is required.",
  ZeroHolder: "A policy holder address is required.",
  ZeroAsset: "The payout asset address is required.",
  USER_REJECTED: "The wallet signature request was rejected.",
};

const CODE_BY_ERROR: Record<string, string> = {
  DuplicateDocument: "DUPLICATE_DOCUMENT",
  DuplicateDocumentInCall: "DUPLICATE_DOCUMENT",
  ClaimNotFound: "NOT_FOUND",
  PolicyNotFound: "NOT_FOUND",
  InvalidStatusTransition: "INVALID_STATUS",
  PolicyInactive: "INVALID_STATUS",
  PolicyEnded: "INVALID_STATUS",
  PolicyAlreadyEnded: "INVALID_STATUS",
  PolicyNotExpired: "INVALID_STATUS",
  ClaimSubmissionOutsidePolicyPeriod: "INVALID_STATUS",
  CallerNotAdmin: "UNAUTHORIZED",
  CallerNotInsurer: "UNAUTHORIZED",
  CallerNotIssuerOrAdmin: "UNAUTHORIZED",
  CallerNotClaimant: "UNAUTHORIZED",
  CallerNotHolder: "UNAUTHORIZED",
  CallerNotVerifier: "UNAUTHORIZED",
  CallerNotAssignedVerifier: "UNAUTHORIZED",
  CallerNotAuthorizedForInfoRequest: "UNAUTHORIZED",
  CallerNotInsurerOrAdmin: "UNAUTHORIZED",
  AccessControlUnauthorizedAccount: "UNAUTHORIZED",
  VerifierRoleRequired: "UNAUTHORIZED",
  ConflictOfInterest: "UNAUTHORIZED",
  CoverageExceeded: "INVALID_INPUT",
  ApprovedAmountExceedsClaim: "INVALID_INPUT",
  InsufficientInsurerBalance: "INSUFFICIENT_FUNDS",
  InsufficientVaultLiquidity: "INSUFFICIENT_FUNDS",
  EnforcedPause: "CONTRACT_PAUSED",
  ExpectedPause: "INVALID_STATUS",
  UnsupportedToken: "INVALID_INPUT",
  InvalidConfidence: "INVALID_INPUT",
  InvalidDocumentCount: "INVALID_INPUT",
  TotalDocumentsExceeded: "INVALID_INPUT",
  ZeroClaimedAmount: "INVALID_INPUT",
  ZeroApprovedAmount: "INVALID_INPUT",
  ZeroIncidentHash: "INVALID_INPUT",
  ZeroDocumentHash: "INVALID_INPUT",
  ZeroReportHash: "INVALID_INPUT",
  ZeroNoteHash: "INVALID_INPUT",
  ZeroReasonHash: "INVALID_INPUT",
  InvalidPolicyPeriod: "INVALID_INPUT",
  ZeroCoverageAmount: "INVALID_INPUT",
  ZeroTermsHash: "INVALID_INPUT",
  USER_REJECTED: "USER_REJECTED",
};

const NETWORK_PATTERNS = [
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "NETWORK_ERROR",
  "TIMEOUT",
  "FETCH FAILED",
  "COULD NOT DETECT NETWORK",
  "FAILED TO FETCH",
];

function collectStrings(value: unknown, depth = 0, seen = new Set<unknown>()): string[] {
  if (value == null || depth > 6) return [];
  if (typeof value === "string") return [value];
  if (typeof value !== "object") return [];
  if (seen.has(value)) return [];
  seen.add(value);

  const strings: string[] = [];
  if (value instanceof Error) strings.push(value.message);
  if (Array.isArray(value)) {
    for (const item of value) strings.push(...collectStrings(item, depth + 1, seen));
    return strings;
  }

  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (typeof nested === "string") {
      strings.push(key === "name" || key === "errorName" ? nested : nested);
    } else if (typeof nested === "object") {
      strings.push(...collectStrings(nested, depth + 1, seen));
    }
  }
  return strings;
}

function knownErrorName(strings: string[]): string | undefined {
  for (const value of strings) {
    const exact = Object.keys(FRIENDLY_MESSAGES).find((name) => value === name);
    if (exact) return exact;
    const embedded = Object.keys(FRIENDLY_MESSAGES).find((name) => value.includes(name));
    if (embedded) return embedded;
  }
  return undefined;
}

export function mapChainError(error: unknown): ServiceError {
  if (error instanceof ServiceError) return error;

  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: unknown }).code === "ACTION_REJECTED"
  ) {
    return new ServiceError(FRIENDLY_MESSAGES.USER_REJECTED, "USER_REJECTED");
  }

  const strings = collectStrings(error);
  const haystack = strings.join(" ").toUpperCase();
  const errorName = knownErrorName(strings);

  if (NETWORK_PATTERNS.some((pattern) => haystack.includes(pattern))) {
    return new ServiceError(
      "Could not reach the local chain. Make sure it is running with npm run chain:up.",
      "NETWORK_ERROR",
    );
  }

  if (errorName) {
    return new ServiceError(
      FRIENDLY_MESSAGES[errorName],
      CODE_BY_ERROR[errorName] ?? "CONTRACT_ERROR",
    );
  }

  const genericRevert = /execution reverted:?\s*([A-Za-z0-9_]+)?/i.exec(strings.join(" "));
  if (genericRevert?.[1]) {
    return new ServiceError(
      `The contract rejected this request (${genericRevert[1]}).`,
      "CONTRACT_ERROR",
    );
  }

  if (haystack.includes("CALL_EXCEPTION") || haystack.includes("EXECUTION REVERTED")) {
    return new ServiceError(
      "The contract rejected this request. Check the values and try again.",
      "CONTRACT_ERROR",
    );
  }

  const message =
    error instanceof Error && error.message.trim()
      ? error.message
      : "An unexpected chain error occurred.";
  return new ServiceError(message, "CHAIN_ERROR");
}

export async function chainCall<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    throw mapChainError(error);
  }
}
