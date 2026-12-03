import type { ContractTransactionResponse, Wallet } from "ethers";
import type {
  Claim,
  ClaimDraft,
  Document,
  Role,
  VerifierChecklistItem,
} from "@/types";
import type { ClaimWriteHooks, VerificationInput } from "@/services/claimService";
import { walletService } from "@/services/walletService";
import { ServiceError } from "@/services/base";
import {
  createClaimNotification,
  type ClaimNotificationAction,
} from "@/services/notificationService";
import { getDevAccount, getDevAccountByAddress } from "./devAccounts";
import { getChainContracts } from "./contracts";
import { dollarsToUsdc } from "./units";
import {
  invalidateChainSnapshot,
  loadChainSnapshot,
  normalizeAddress,
  userIdForAddress,
  type ChainSnapshot,
} from "./data";
import { executeContractWrite, type TxResult } from "./tx";
import { hashJson } from "./hash";
import {
  assertClaimActionStatus,
  claimWriteMethod,
  claimWriteRoleError,
  mapClaimWriteError,
  type ClaimWriteAction,
} from "./claimWriteRules";

type ClaimWriteMethods = {
  submitClaim: (
    policyId: bigint,
    claimedAmount: bigint,
    incidentHash: string,
    documentHashes: string[],
  ) => Promise<ContractTransactionResponse>;
  claimForVerification: (claimId: bigint) => Promise<ContractTransactionResponse>;
  assignVerifier: (claimId: bigint, verifier: string) => Promise<ContractTransactionResponse>;
  verifyClaim: (
    claimId: bigint,
    reportHash: string,
    confidence: number,
  ) => Promise<ContractTransactionResponse>;
  flagClaim: (
    claimId: bigint,
    reportHash: string,
    confidence: number,
  ) => Promise<ContractTransactionResponse>;
  requestInfo: (claimId: bigint, noteHash: string) => Promise<ContractTransactionResponse>;
  respondToInfo: (
    claimId: bigint,
    newDocumentHashes: string[],
  ) => Promise<ContractTransactionResponse>;
  approveClaim: (
    claimId: bigint,
    approvedAmount: bigint,
    reasonHash: string,
  ) => Promise<ContractTransactionResponse>;
  rejectClaim: (claimId: bigint, reasonHash: string) => Promise<ContractTransactionResponse>;
};

export interface ClaimWriteOutcome {
  claim: Claim;
  receipt: TxResult;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

function writeContract(contract: unknown, signer: Wallet): ClaimWriteMethods {
  return (contract as { connect: (signer: Wallet) => unknown }).connect(
    signer,
  ) as ClaimWriteMethods;
}

function signerRole(signer: Wallet): Role | null {
  return getDevAccountByAddress(signer.address)?.role ?? null;
}

function requireSigner(action: ClaimWriteAction): Wallet {
  const signer = walletService.getActiveSigner();
  if (!signer) {
    throw new ServiceError(
      "Connect the local dev wallet before sending a transaction.",
      "WALLET_NOT_CONNECTED",
    );
  }
  const error = claimWriteRoleError(signerRole(signer), action);
  if (error) throw error;
  return signer;
}

function claimIdFrom(value: string): string {
  return value.replace(/^claim:/, "");
}

function claimNumberFor(id: string, submittedAt: string): string {
  return `CLM-${new Date(submittedAt).getUTCFullYear()}-${String(2400 + Number(id)).padStart(4, "0")}`;
}

function addressMatches(value: string | undefined, address: string): boolean {
  return Boolean(value) && normalizeAddress(value ?? "") === address.toLowerCase();
}

function documentMetadata(document: Document): Record<string, unknown> {
  return {
    id: document.id,
    name: document.name,
    type: document.type,
    size: document.size,
    mimeType: document.mimeType,
    hash: document.contentHash ?? document.ipfsHash,
    uploadedAt: document.uploadedAt,
    uploadedBy: document.uploadedBy,
  };
}

function storedDocuments(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}

async function readClaim(claimId: string): Promise<Claim> {
  invalidateChainSnapshot();
  const fresh = await loadChainSnapshot();
  const claim = fresh.claims.find((item) => item.id === claimId);
  if (!claim) {
    throw new ServiceError("The transaction was mined but the claim could not be read back.", "CHAIN_ERROR");
  }
  return claim;
}

function notify(claim: Claim, action: ClaimNotificationAction): void {
  createClaimNotification({
    id: claim.id,
    claimNumber: claim.claimNumber,
    customerId: claim.customerId,
    action,
  });
}

function requirePolicyPeriod(policyStart: string, policyEnd: string, incidentDate: string): void {
  const start = policyStart.slice(0, 10);
  const end = policyEnd.slice(0, 10);
  if (incidentDate < start || incidentDate > end) {
    throw new ServiceError(
      "The incident date falls outside the policy cover period.",
      "INVALID_INPUT",
    );
  }
}

function requireClaim(snapshot: ChainSnapshot, claimId: string): Claim {
  const claim = snapshot.claims.find((item) => item.id === claimId);
  if (!claim) throw new ServiceError(`Claim ${claimId} not found`, "NOT_FOUND");
  return claim;
}

function requireAssignedVerifier(claim: Claim, signer: Wallet): void {
  if (!addressMatches(claim.verifierId, signer.address)) {
    throw new ServiceError("Only the assigned verifier can perform this action.", "UNAUTHORIZED");
  }
}

function requireIssuerOrAdmin(claim: Claim, signer: Wallet, message: string): void {
  if (signerRole(signer) === "admin") return;
  if (!addressMatches(claim.insurerId, signer.address)) {
    throw new ServiceError(message, "UNAUTHORIZED");
  }
}

function resolveVerifier(
  verifierId: string | undefined,
  snapshot: ChainSnapshot,
  claimant: string,
): string {
  const directAccount = getDevAccount(verifierId);
  const directAddress = directAccount?.address ?? (verifierId ? normalizeAddress(verifierId) : "");
  const defaultAccount = getDevAccount("verifier");
  const user = verifierId ? snapshot.userById.get(verifierId.toLowerCase()) : undefined;
  const address = (
    directAddress ||
    user?.walletAddress ||
    defaultAccount?.address ||
    ""
  ).toLowerCase();

  if (!ADDRESS_PATTERN.test(address)) {
    throw new ServiceError("Select a known verifier account.", "NOT_FOUND");
  }
  if (address === claimant.toLowerCase()) {
    throw new ServiceError("The claimant cannot act as the verifier for their own claim.", "UNAUTHORIZED");
  }
  return address;
}

export async function submitClaimOnChain(
  draft: ClaimDraft,
  hooks: ClaimWriteHooks = {},
): Promise<ClaimWriteOutcome> {
  const signer = requireSigner("submit");
  const snapshot = await loadChainSnapshot();
  const policy = snapshot.policies.find((item) => item.id === draft.policyId);
  if (!policy) throw new ServiceError("Selected policy not found", "NOT_FOUND");
  if (!addressMatches(policy.customerId, signer.address)) {
    throw new ServiceError("Connect the policyholder wallet to submit this claim.", "UNAUTHORIZED");
  }
  requirePolicyPeriod(policy.startDate, policy.endDate, draft.incidentDate);

  const documentHashes = draft.documents.map((document) => {
    if (!document.contentHash) {
      throw new ServiceError(
        "A document could not be hashed. Re-attach the files and try again.",
        "INVALID_INPUT",
      );
    }
    return document.contentHash;
  });
  if (documentHashes.length === 0) {
    throw new ServiceError("Attach at least one document", "INVALID_INPUT");
  }

  const claimedAmount = dollarsToUsdc(draft.amount);
  if (claimedAmount <= BigInt(0)) {
    throw new ServiceError("The claimed amount must be greater than zero.", "INVALID_INPUT");
  }

  const incidentHash = await hashJson({
    policyId: draft.policyId,
    incidentDate: draft.incidentDate,
    location: draft.location.trim(),
    description: draft.description.trim(),
    amount: draft.amount,
  });
  const predictedId = String(snapshot.rawClaims.length + 1);
  const submittedAt = new Date().toISOString();
  const claimNumber = claimNumberFor(predictedId, submittedAt);
  const contract = writeContract(snapshot.contracts.claimRegistry, signer);

  const receipt = await executeContractWrite(
    () =>
      contract.submitClaim(
        BigInt(draft.policyId),
        claimedAmount,
        incidentHash,
        documentHashes,
      ),
    { onSubmitted: hooks.onSubmitted },
  );

  snapshot.metadata.set("claim", predictedId, {
    claimNumber,
    description: draft.description.trim(),
    location: draft.location.trim(),
    incidentDate: draft.incidentDate,
    documents: draft.documents.map(documentMetadata),
    fraudScore: 6 + (Number.parseInt(incidentHash.slice(2, 6), 16) % 29),
  });

  const claim = await readClaim(predictedId);
  notify(claim, "submitted");
  return { claim, receipt };
}

export async function assignClaimOnChain(
  claimId: string,
  verifierId?: string,
  hooks: ClaimWriteHooks = {},
): Promise<ClaimWriteOutcome> {
  const signer = requireSigner("assign");
  const snapshot = await loadChainSnapshot();
  const id = claimIdFrom(claimId);
  const claim = requireClaim(snapshot, id);
  assertClaimActionStatus(claim.status, "assign");
  const role = signerRole(signer);
  const method = claimWriteMethod("assign", role);
  const contract = writeContract(snapshot.contracts.claimRegistry, signer);

  if (method === "claimForVerification") {
    if (addressMatches(claim.customerId, signer.address)) {
      throw new ServiceError(
        "The claimant cannot act as the verifier for their own claim.",
        "UNAUTHORIZED",
      );
    }
    const receipt = await executeContractWrite(
      () => contract.claimForVerification(BigInt(id)),
      { onSubmitted: hooks.onSubmitted },
    );
    const updated = await readClaim(id);
    notify(updated, "under_verification");
    return { claim: updated, receipt };
  }

  const verifier = resolveVerifier(verifierId, snapshot, normalizeAddress(claim.customerId));
  const receipt = await executeContractWrite(
    () => contract.assignVerifier(BigInt(id), verifier),
    { onSubmitted: hooks.onSubmitted },
  );
  const updated = await readClaim(id);
  notify(updated, "under_verification");
  return { claim: updated, receipt };
}

export async function verifyClaimOnChain(
  claimId: string,
  input: VerificationInput,
  hooks: ClaimWriteHooks = {},
): Promise<ClaimWriteOutcome> {
  const signer = requireSigner("verify");
  const snapshot = await loadChainSnapshot();
  const id = claimIdFrom(claimId);
  const claim = requireClaim(snapshot, id);
  assertClaimActionStatus(claim.status, "verify");
  requireAssignedVerifier(claim, signer);

  const report = {
    claimId: id,
    verifier: signer.address.toLowerCase(),
    checklist: input.checklist,
    recommendation: input.recommendation,
    comments: input.comments.trim(),
    confidence: input.confidence,
  };
  const reportHash = await hashJson(report);
  const contract = writeContract(snapshot.contracts.claimRegistry, signer);
  const needsInfo = input.recommendation === "needs_info";

  const receipt = needsInfo
    ? await executeContractWrite(
        () => contract.requestInfo(BigInt(id), reportHash),
        { onSubmitted: hooks.onSubmitted },
      )
    : await executeContractWrite(
        () => contract.verifyClaim(BigInt(id), reportHash, input.confidence),
        { onSubmitted: hooks.onSubmitted },
      );

  const verifiedAt = new Date().toISOString();
  snapshot.metadata.set("claim", id, {
    verifierReport: {
      id: `${id}:report`,
      claimId: id,
      verifiedBy: signer.address.toLowerCase(),
      verifierName: input.verifierName,
      verifiedAt,
      checklist: input.checklist,
      recommendation: input.recommendation,
      comments: input.comments.trim(),
      confidence: input.confidence,
    },
    ...(needsInfo ? { infoRequest: input.comments.trim() } : {}),
  });

  const updated = await readClaim(id);
  notify(updated, needsInfo ? "info_requested" : "verified");
  return { claim: updated, receipt };
}

export async function flagClaimOnChain(
  claimId: string,
  comments: string,
  hooks: ClaimWriteHooks = {},
): Promise<ClaimWriteOutcome> {
  const signer = requireSigner("flag");
  const snapshot = await loadChainSnapshot();
  const id = claimIdFrom(claimId);
  const claim = requireClaim(snapshot, id);
  assertClaimActionStatus(claim.status, "flag");
  requireAssignedVerifier(claim, signer);

  const reportHash = await hashJson({
    claimId: id,
    verifier: signer.address.toLowerCase(),
    comments: comments.trim(),
  });
  const contract = writeContract(snapshot.contracts.claimRegistry, signer);
  const receipt = await executeContractWrite(
    () => contract.flagClaim(BigInt(id), reportHash, 100),
    { onSubmitted: hooks.onSubmitted },
  );

  snapshot.metadata.set("claim", id, {
    infoRequest: comments.trim(),
    verifierReport: {
      id: `${id}:report`,
      claimId: id,
      verifiedBy: signer.address.toLowerCase(),
      verifierName: getDevAccountByAddress(signer.address)?.label ?? "Verifier",
      verifiedAt: new Date().toISOString(),
      checklist: [] as VerifierChecklistItem[],
      recommendation: "reject",
      comments: comments.trim(),
      confidence: 100,
    },
  });

  const updated = await readClaim(id);
  notify(updated, "info_requested");
  return { claim: updated, receipt };
}

export async function requestInfoOnChain(
  claimId: string,
  message: string,
  hooks: ClaimWriteHooks = {},
): Promise<ClaimWriteOutcome> {
  const signer = requireSigner("request_info");
  const snapshot = await loadChainSnapshot();
  const id = claimIdFrom(claimId);
  const claim = requireClaim(snapshot, id);
  assertClaimActionStatus(claim.status, "request_info");

  if (signerRole(signer) !== "admin" && !addressMatches(claim.insurerId, signer.address)) {
    requireAssignedVerifier(claim, signer);
  }

  const noteHash = await hashJson({
    claimId: id,
    requestedBy: signer.address.toLowerCase(),
    message: message.trim(),
  });
  const contract = writeContract(snapshot.contracts.claimRegistry, signer);
  const receipt = await executeContractWrite(
    () => contract.requestInfo(BigInt(id), noteHash),
    { onSubmitted: hooks.onSubmitted },
  );

  snapshot.metadata.set("claim", id, { infoRequest: message.trim() });
  const updated = await readClaim(id);
  notify(updated, "info_requested");
  return { claim: updated, receipt };
}

export async function respondToInfoOnChain(
  claimId: string,
  newDocumentHashes: string[],
  documents: Document[] = [],
  hooks: ClaimWriteHooks = {},
): Promise<ClaimWriteOutcome> {
  const signer = requireSigner("respond_info");
  const snapshot = await loadChainSnapshot();
  const id = claimIdFrom(claimId);
  const claim = requireClaim(snapshot, id);
  assertClaimActionStatus(claim.status, "respond_info");
  if (!addressMatches(claim.customerId, signer.address)) {
    throw new ServiceError("Only the claimant can respond to this request.", "UNAUTHORIZED");
  }
  if (newDocumentHashes.length === 0) {
    throw new ServiceError("Attach at least one new document", "INVALID_INPUT");
  }

  const contract = writeContract(snapshot.contracts.claimRegistry, signer);
  const receipt = await executeContractWrite(
    () => contract.respondToInfo(BigInt(id), newDocumentHashes),
    { onSubmitted: hooks.onSubmitted },
  );

  const existing: Record<string, unknown> = snapshot.metadata.get("claim", id, {});
  snapshot.metadata.set("claim", id, {
    documents: [
      ...storedDocuments(existing.documents),
      ...documents.map(documentMetadata),
    ],
  });

  const updated = await readClaim(id);
  notify(updated, "info_provided");
  return { claim: updated, receipt };
}

export async function decideClaimOnChain(
  claimId: string,
  decision: "approved" | "rejected",
  reason: string,
  approvedAmount: number,
  hooks: ClaimWriteHooks = {},
): Promise<ClaimWriteOutcome> {
  const signer = requireSigner(decision === "approved" ? "approve" : "reject");
  const snapshot = await loadChainSnapshot();
  const id = claimIdFrom(claimId);
  const claim = requireClaim(snapshot, id);
  assertClaimActionStatus(
    claim.status,
    decision === "approved" ? "approve" : "reject",
  );
  requireIssuerOrAdmin(claim, signer, "Only the issuing insurer or an admin can decide this claim.");

  const reasonHash = await hashJson({
    claimId: id,
    decision,
    insurer: signer.address.toLowerCase(),
    reason: reason.trim(),
  });
  const contract = writeContract(snapshot.contracts.claimRegistry, signer);

  const receipt =
    decision === "approved"
      ? await executeContractWrite(
          () =>
            contract.approveClaim(
              BigInt(id),
              dollarsToUsdc(approvedAmount),
              reasonHash,
            ),
          { onSubmitted: hooks.onSubmitted },
        )
      : await executeContractWrite(
          () => contract.rejectClaim(BigInt(id), reasonHash),
          { onSubmitted: hooks.onSubmitted },
        );

  snapshot.metadata.set("claim", id, {
    decisionReason: reason.trim(),
    approvedAmount,
  });
  const updated = await readClaim(id);
  notify(updated, decision);
  return { claim: updated, receipt };
}

export async function markDocumentVerifiedOnChain(
  claimId: string,
  documentId: string,
  verified: boolean,
): Promise<Claim> {
  const snapshot = await loadChainSnapshot();
  const id = claimIdFrom(claimId);
  const claim = requireClaim(snapshot, id);
  assertClaimActionStatus(claim.status, "mark_document");
  const document = claim.documents.find((item) => item.id === documentId);
  if (!document) throw new ServiceError(`Document ${documentId} not found`, "NOT_FOUND");

  const meta: Record<string, unknown> = snapshot.metadata.get("claim", id, {});
  const existing = Array.isArray(meta.verifiedDocumentHashes)
    ? meta.verifiedDocumentHashes.map(String)
    : [];
  const next = new Set(existing);
  if (verified) next.add(document.ipfsHash);
  else next.delete(document.ipfsHash);
  snapshot.metadata.set("claim", id, { verifiedDocumentHashes: [...next] });

  return readClaim(id);
}

export function claimRegistryAddress(): string {
  return String(getChainContracts().claimRegistry.target);
}

export { mapClaimWriteError };


