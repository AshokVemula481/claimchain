import { keccak256, toUtf8Bytes, type ContractTransactionResponse, type Wallet } from "ethers";
import { POLICY_TYPE_TO_CONTRACT } from "@/contracts";
import type { Policy, PolicyDraft, PolicyStatus, Role } from "@/types";
import { walletService } from "@/services/walletService";
import { ServiceError } from "@/services/base";
import {
  createPolicyNotification,
  type PolicyNotificationAction,
} from "@/services/notificationService";
import { getDevAccount, getDevAccountByAddress } from "./devAccounts";
import { getChainContracts } from "./contracts";
import { dateToSeconds, dollarsToUsdc } from "./units";
import {
  invalidateChainSnapshot,
  loadChainSnapshot,
  normalizeAddress,
  userIdForAddress,
  type ChainSnapshot,
} from "./data";
import { executeContractWrite, type TxResult } from "./tx";
import {
  assertPolicyStatusTransition,
  policyStatusActionLabel,
  policyWriteMethod,
  policyWriteRoleError,
  type PolicyStatusWriteMethod,
  type PolicyWriteAction,
} from "./policyWriteRules";

type PolicyWriteMethods = {
  issuePolicy: (...args: unknown[]) => Promise<ContractTransactionResponse>;
} & Record<PolicyStatusWriteMethod, (id: bigint) => Promise<ContractTransactionResponse>>;

function writeContract(contract: unknown, signer: Wallet): PolicyWriteMethods {
  return (contract as { connect: (signer: Wallet) => unknown }).connect(
    signer,
  ) as PolicyWriteMethods;
}

export interface PolicyWriteHooks {
  onSubmitted?: (txHash: string) => void;
}

export interface PolicyWriteOutcome {
  policy: Policy;
  receipt: TxResult;
}

const STATUS_NOTIFICATION_ACTION: Record<PolicyStatus, PolicyNotificationAction> = {
  active: "reactivated",
  pending: "suspended",
  lapsed: "cancelled",
  expired: "expired",
};

const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

function signerRole(signer: Wallet): Role | null {
  return getDevAccountByAddress(signer.address)?.role ?? null;
}

function requirePolicySigner(action: PolicyWriteAction): Wallet {
  const signer = walletService.getActiveSigner();
  if (!signer) {
    throw new ServiceError(
      "Connect the local dev wallet before sending a transaction.",
      "WALLET_NOT_CONNECTED",
    );
  }
  const error = policyWriteRoleError(signerRole(signer), action);
  if (error) throw error;
  return signer;
}

function resolveCustomer(
  customerId: string,
  snapshot: ChainSnapshot,
): { address: string; name: string } {
  const account = getDevAccount(customerId);
  if (account) return { address: account.address.toLowerCase(), name: account.label };

  const user = snapshot.userById.get(customerId.toLowerCase());
  if (user) return { address: user.walletAddress.toLowerCase(), name: user.name };

  const normalized = normalizeAddress(customerId);
  if (ADDRESS_PATTERN.test(normalized)) {
    const byAddress = snapshot.userByAddress.get(normalized);
    return {
      address: normalized,
      name: byAddress?.name ?? `Chain account ${normalized.slice(0, 6)}`,
    };
  }

  throw new ServiceError("Select a known customer account.", "NOT_FOUND");
}

function policyNumberFor(id: string, type: PolicyDraft["type"]): string {
  return `CC-${type.slice(0, 2).toUpperCase()}-${new Date().getUTCFullYear()}-${id.padStart(4, "0")}`;
}

function metadataName(address: string, snapshot: ChainSnapshot, fallback: string): string {
  return (
    snapshot.userByAddress.get(address.toLowerCase())?.name ??
    getDevAccountByAddress(address)?.label ??
    fallback
  );
}

export async function createPolicyOnChain(
  draft: PolicyDraft,
  hooks: PolicyWriteHooks = {},
): Promise<PolicyWriteOutcome> {
  const signer = requirePolicySigner("issue");
  const snapshot = await loadChainSnapshot();
  const customer = resolveCustomer(draft.customerId, snapshot);
  const startDate = dateToSeconds(draft.startDate);
  const endDate = dateToSeconds(draft.endDate);

  if (endDate <= startDate) {
    throw new ServiceError("The policy end date must be after its start date.", "INVALID_INPUT");
  }

  const policyId = String(snapshot.rawPolicies.length + 1);
  const policyNumber = policyNumberFor(policyId, draft.type);
  const coverageAmount = dollarsToUsdc(draft.coverageAmount);
  const premium = dollarsToUsdc(draft.premium);
  const termsHash = keccak256(
    toUtf8Bytes(
      JSON.stringify({
        policyNumber,
        holder: customer.address,
        insurer: signer.address.toLowerCase(),
        type: draft.type,
        coverageAmount: draft.coverageAmount,
        premium: draft.premium,
        deductible: draft.deductible,
        startDate: new Date(startDate * 1000).toISOString(),
        endDate: new Date(endDate * 1000).toISOString(),
        assetDescription: draft.assetDescription.trim(),
      }),
    ),
  );

  const contract = writeContract(snapshot.contracts.policyRegistry, signer);
  const receipt = await executeContractWrite(
    () =>
      contract.issuePolicy(
        customer.address,
        POLICY_TYPE_TO_CONTRACT[draft.type],
        coverageAmount,
        premium,
        BigInt(startDate),
        BigInt(endDate),
        termsHash,
      ),
    { onSubmitted: hooks.onSubmitted },
  );

  snapshot.metadata.set("policy", policyId, {
    policyNumber,
    deductible: draft.deductible,
    assetDescription: draft.assetDescription.trim(),
    customerName: customer.name,
    insurerName: metadataName(signer.address, snapshot, "Dev Insurer"),
  });

  createPolicyNotification({
    id: policyId,
    policyNumber,
    customerId: userIdForAddress(customer.address),
    action: "issued",
  });

  invalidateChainSnapshot();
  const fresh = await loadChainSnapshot();
  const policy = fresh.policies.find((item) => item.id === policyId);
  if (!policy) {
    throw new ServiceError("The policy was mined but could not be read back.", "CHAIN_ERROR");
  }

  return { policy, receipt };
}

export async function updatePolicyStatusOnChain(
  policyId: string,
  status: PolicyStatus,
  hooks: PolicyWriteHooks = {},
): Promise<PolicyWriteOutcome> {
  const signer = requirePolicySigner("status");
  const snapshot = await loadChainSnapshot();
  const id = policyId.replace(/^policy:/, "");
  const policy = snapshot.policies.find((item) => item.id === id);
  if (!policy) {
    throw new ServiceError(`Policy ${policyId} not found`, "NOT_FOUND");
  }

  assertPolicyStatusTransition(policy.status, status, policy.endDate);
  const method = policyWriteMethod(status);
  const contract = writeContract(snapshot.contracts.policyRegistry, signer);
  const receipt = await executeContractWrite(() => contract[method](BigInt(id)), {
    onSubmitted: hooks.onSubmitted,
  });

  createPolicyNotification({
    id,
    policyNumber: policy.policyNumber,
    customerId: policy.customerId,
    action: STATUS_NOTIFICATION_ACTION[status],
  });

  invalidateChainSnapshot();
  const fresh = await loadChainSnapshot();
  const updated = fresh.policies.find((item) => item.id === id);
  if (!updated) {
    throw new ServiceError(
      "The status changed but the policy could not be read back.",
      "CHAIN_ERROR",
    );
  }

  return { policy: updated, receipt };
}

export function policyStatusActionText(status: PolicyStatus): string {
  return policyStatusActionLabel(status);
}

export function policyRegistryAddress(): string {
  return String(getChainContracts().policyRegistry.target);
}
