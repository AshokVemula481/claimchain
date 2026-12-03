import type { Contract, EventLog, Provider } from "ethers";
import {
  CLAIM_STATUS_FROM_CONTRACT,
  POLICY_STATUS_FROM_CONTRACT,
  POLICY_TYPE_FROM_CONTRACT,
} from "@/contracts";
import type {
  AuditEvent,
  Claim,
  ClaimStatus,
  Document,
  DocumentType,
  Payout,
  Policy,
  PolicyStatus,
  PolicyType,
  Role,
  TimelineStep,
  User,
  VerifierChecklistItem,
  VerifierReport,
} from "@/types";
import { VERIFIER_CHECKLIST_TEMPLATE } from "@/lib/constants";
import { ServiceError } from "@/services/base";
import { getChainConfig } from "./config";
import { getChainContracts, type ChainContracts } from "./contracts";
import { queryFilterBounded } from "./events";
import { mapChainError } from "./errors";
import { openMetadataStore, type MetadataStore } from "./metadataStore";
import { getProvider } from "./provider";
import { secondsToIso, usdcToDollars } from "./units";

export interface RawPolicy {
  id: bigint;
  holder: string;
  policyType: bigint;
  coverageAmount: bigint;
  coverageUsed: bigint;
  premium: bigint;
  startDate: bigint;
  endDate: bigint;
  status: bigint;
  termsHash: string;
  issuer: string;
  issuedAt: bigint;
}

export interface RawClaim {
  id: bigint;
  policyId: bigint;
  claimant: string;
  claimedAmount: bigint;
  approvedAmount: bigint;
  status: bigint;
  incidentHash: string;
  documentHashes: string[];
  assignedVerifier: string;
  reportHash: string;
  confidence: bigint;
  flagged: boolean;
  submittedAt: bigint;
  updatedAt: bigint;
}

export interface RawChainEvent {
  eventName: string;
  transactionHash: string;
  blockNumber: number;
  logIndex: number;
  args: Record<string, unknown>;
  timestamp: string;
  gasUsed: number;
}

export interface ChainSnapshot {
  provider: Provider;
  contracts: ChainContracts;
  chainId: number;
  deploymentId: string;
  metadata: MetadataStore;
  latestBlock: number;
  users: User[];
  rawPolicies: RawPolicy[];
  rawClaims: RawClaim[];
  rawEvents: RawChainEvent[];
  policies: Policy[];
  claims: Claim[];
  userByAddress: Map<string, User>;
  userById: Map<string, User>;
  rawPolicyById: Map<string, RawPolicy>;
  rawClaimById: Map<string, RawClaim>;
}

export const DEV_USERS = [
  {
    address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    role: "admin",
    name: "Dev Admin",
    email: "admin@claimchain.local",
    organization: "ClaimChain Dev",
    avatarAccent: "#22c55e",
  },
  {
    address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    role: "insurer",
    name: "Dev Insurer",
    email: "insurer@claimchain.local",
    organization: "ClaimChain Assurance",
    avatarAccent: "#6366f1",
  },
  {
    address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    role: "verifier",
    name: "Dev Verifier",
    email: "verifier@claimchain.local",
    organization: "Chain Verification Desk",
    avatarAccent: "#ec4899",
  },
  {
    address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    role: "customer",
    name: "Dev Customer",
    email: "customer@claimchain.local",
    organization: "Policyholder",
    avatarAccent: "#f59e0b",
  },
] as const satisfies ReadonlyArray<{
  address: string;
  role: Role;
  name: string;
  email: string;
  organization: string;
  avatarAccent: string;
}>;

const ROLE_PRIORITY: Record<Role, number> = {
  admin: 4,
  insurer: 3,
  verifier: 2,
  customer: 1,
};

const TYPE_LABELS: Record<PolicyType, string> = {
  health: "Health",
  vehicle: "Vehicle",
  life: "Life",
  property: "Property",
};

const STATUS_EVENT_TO_CLAIM_STATUS: Record<string, ClaimStatus> = {
  ClaimSubmitted: "submitted",
  ClaimAssigned: "under_verification",
  InfoRequested: "info_requested",
  EvidenceVerified: "verified",
  ClaimApproved: "approved",
  ClaimRejected: "rejected",
  ClaimPaid: "paid",
};

const TIMELINE_LABELS: Record<ClaimStatus, string> = {
  submitted: "Claim Submitted",
  under_verification: "Verification Started",
  verified: "Evidence Verified",
  info_requested: "Information Requested",
  approved: "Claim Approved",
  rejected: "Claim Rejected",
  paid: "Payout Settled",
};

let cachedSnapshot: { key: string; expiresAt: number; promise: Promise<ChainSnapshot> } | undefined;

function snapshotKey(): string {
  const { chainId, rpcUrl } = getChainConfig();
  return `${chainId}|${rpcUrl}`;
}

export async function loadChainSnapshot(): Promise<ChainSnapshot> {
  const key = snapshotKey();
  const now = Date.now();
  if (cachedSnapshot && cachedSnapshot.key === key && cachedSnapshot.expiresAt > now) {
    return cachedSnapshot.promise;
  }

  const promise = buildSnapshot().catch((error) => {
    if (cachedSnapshot?.promise === promise) cachedSnapshot = undefined;
    throw mapChainError(error);
  });
  cachedSnapshot = { key, expiresAt: now + 1_000, promise };
  return promise;
}

export function invalidateChainSnapshot(): void {
  cachedSnapshot = undefined;
}

async function buildSnapshot(): Promise<ChainSnapshot> {
  const provider = getProvider();
  const contracts = getChainContracts(provider);
  const { chainId } = getChainConfig();
  const latestBlock = await provider.getBlockNumber();
  const metadata = await openMetadataStore(provider, chainId);

  const [rawPolicies, rawClaims, rawEvents] = await Promise.all([
    readPolicies(contracts),
    readClaims(contracts),
    readEvents(contracts, provider),
  ]);

  const users = await buildUsers(contracts, rawPolicies, rawClaims);
  const userByAddress = new Map(users.map((user) => [user.walletAddress.toLowerCase(), user]));
  const userById = new Map(users.map((user) => [user.id.toLowerCase(), user]));
  const rawPolicyById = new Map(rawPolicies.map((policy) => [String(policy.id), policy]));
  const rawClaimById = new Map(rawClaims.map((claim) => [String(claim.id), claim]));

  const policies = rawPolicies.map((policy) =>
    buildPolicy(policy, users, userByAddress, rawEvents, metadata),
  );
  const claims = rawClaims.map((claim) =>
    buildClaim(claim, rawPolicyById, userByAddress, rawEvents, metadata),
  );

  return {
    provider,
    contracts,
    chainId,
    deploymentId: metadata.deploymentId,
    metadata,
    latestBlock,
    users,
    rawPolicies,
    rawClaims,
    rawEvents,
    policies,
    claims,
    userByAddress,
    userById,
    rawPolicyById,
    rawClaimById,
  };
}

async function readPolicies(contracts: ChainContracts): Promise<RawPolicy[]> {
  const count = Number(await contracts.policyRegistry.policyCount());
  return Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const policy = (await contracts.policyRegistry.getPolicy(index + 1)) as RawPolicy;
      return {
        id: BigInt(policy.id),
        holder: String(policy.holder),
        policyType: BigInt(policy.policyType),
        coverageAmount: BigInt(policy.coverageAmount),
        coverageUsed: BigInt(policy.coverageUsed),
        premium: BigInt(policy.premium),
        startDate: BigInt(policy.startDate),
        endDate: BigInt(policy.endDate),
        status: BigInt(policy.status),
        termsHash: String(policy.termsHash),
        issuer: String(policy.issuer),
        issuedAt: BigInt(policy.issuedAt),
      };
    }),
  );
}

async function readClaims(contracts: ChainContracts): Promise<RawClaim[]> {
  const count = Number(await contracts.claimRegistry.claimCount());
  return Promise.all(
    Array.from({ length: count }, async (_, index) => {
      const claim = (await contracts.claimRegistry.getClaim(index + 1)) as RawClaim;
      return {
        id: BigInt(claim.id),
        policyId: BigInt(claim.policyId),
        claimant: String(claim.claimant),
        claimedAmount: BigInt(claim.claimedAmount),
        approvedAmount: BigInt(claim.approvedAmount),
        status: BigInt(claim.status),
        incidentHash: String(claim.incidentHash),
        documentHashes: Array.from(claim.documentHashes ?? []).map((value) => String(value)),
        assignedVerifier: String(claim.assignedVerifier),
        reportHash: String(claim.reportHash),
        confidence: BigInt(claim.confidence),
        flagged: Boolean(claim.flagged),
        submittedAt: BigInt(claim.submittedAt),
        updatedAt: BigInt(claim.updatedAt),
      };
    }),
  );
}

async function readEvents(contracts: ChainContracts, provider: Provider): Promise<RawChainEvent[]> {
  const specs: Array<{ contract: Contract; eventName: string }> = [
    { contract: contracts.roleManager, eventName: "RoleGranted" },
    { contract: contracts.roleManager, eventName: "RoleRevoked" },
    { contract: contracts.policyRegistry, eventName: "PolicyIssued" },
    { contract: contracts.policyRegistry, eventName: "PolicyStatusChanged" },
    { contract: contracts.policyRegistry, eventName: "CoverageConsumed" },
    { contract: contracts.claimRegistry, eventName: "ClaimSubmitted" },
    { contract: contracts.claimRegistry, eventName: "ClaimAssigned" },
    { contract: contracts.claimRegistry, eventName: "EvidenceVerified" },
    { contract: contracts.claimRegistry, eventName: "ClaimFlagged" },
    { contract: contracts.claimRegistry, eventName: "InfoRequested" },
    { contract: contracts.claimRegistry, eventName: "InfoProvided" },
    { contract: contracts.claimRegistry, eventName: "ClaimApproved" },
    { contract: contracts.claimRegistry, eventName: "ClaimRejected" },
    { contract: contracts.claimRegistry, eventName: "ClaimPaid" },
    { contract: contracts.claimRegistry, eventName: "ClaimStatusChanged" },
    { contract: contracts.payoutVault, eventName: "FundsDeposited" },
    { contract: contracts.payoutVault, eventName: "FundsWithdrawn" },
    { contract: contracts.payoutVault, eventName: "ClaimSettled" },
    { contract: contracts.payoutVault, eventName: "Paused" },
    { contract: contracts.payoutVault, eventName: "Unpaused" },
  ];

  const groups = await Promise.all(
    specs.map(async ({ contract, eventName }) => {
      const events = await queryFilterBounded(contract, eventName, provider);
      return events.map((event) => ({ eventName, event }));
    }),
  );
  const flat = groups.flat().sort((a, b) => {
    if (a.event.blockNumber === b.event.blockNumber) return a.event.index - b.event.index;
    return a.event.blockNumber - b.event.blockNumber;
  });

  const blockNumbers = [...new Set(flat.map(({ event }) => event.blockNumber))];
  const txHashes = [...new Set(flat.map(({ event }) => event.transactionHash))];
  const [blocks, receipts] = await Promise.all([
    Promise.all(blockNumbers.map((blockNumber) => provider.getBlock(blockNumber))),
    Promise.all(txHashes.map((txHash) => provider.getTransactionReceipt(txHash))),
  ]);
  const timestamps = new Map(
    blocks
      .filter((block) => block !== null)
      .map((block) => [block.number, secondsToIso(block.timestamp)]),
  );
  const gasUsed = new Map(
    receipts
      .filter((receipt) => receipt !== null)
      .map((receipt) => [receipt.hash, Number(receipt.gasUsed)]),
  );

  return flat.map(({ eventName, event }) => ({
    eventName,
    transactionHash: event.transactionHash,
    blockNumber: event.blockNumber,
    logIndex: event.index,
    args: argsToRecord(event),
    timestamp: timestamps.get(event.blockNumber) ?? new Date().toISOString(),
    gasUsed: gasUsed.get(event.transactionHash) ?? 0,
  }));
}

function argsToRecord(event: EventLog): Record<string, unknown> {
  const record: Record<string, unknown> = {};
  const args = event.args;
  if (!args) return record;
  for (const input of event.fragment.inputs) {
    record[input.name] = args[input.name];
  }
  return record;
}

async function buildUsers(
  contracts: ChainContracts,
  policies: RawPolicy[],
  claims: RawClaim[],
): Promise<User[]> {
  const [adminRole, insurerRole, verifierRole] = await Promise.all([
    contracts.roleManager.DEFAULT_ADMIN_ROLE(),
    contracts.roleManager.INSURER_ROLE(),
    contracts.roleManager.VERIFIER_ROLE(),
  ]);
  const [admins, insurers, verifiers] = await Promise.all([
    contracts.roleManager.getRoleMembers(adminRole),
    contracts.roleManager.getRoleMembers(insurerRole),
    contracts.roleManager.getRoleMembers(verifierRole),
  ]);

  const rolesByAddress = new Map<string, Role>();
  const grantRole = (role: Role, addresses: unknown[]) => {
    for (const address of addresses) {
      const key = String(address).toLowerCase();
      const existing = rolesByAddress.get(key);
      if (!existing || ROLE_PRIORITY[role] > ROLE_PRIORITY[existing]) {
        rolesByAddress.set(key, role);
      }
    }
  };
  grantRole("admin", admins as unknown[]);
  grantRole("insurer", insurers as unknown[]);
  grantRole("verifier", verifiers as unknown[]);

  const addresses = new Set<string>(DEV_USERS.map((user) => user.address.toLowerCase()));
  policies.forEach((policy) => {
    addresses.add(policy.holder.toLowerCase());
    addresses.add(policy.issuer.toLowerCase());
  });
  claims.forEach((claim) => {
    addresses.add(claim.claimant.toLowerCase());
    if (
      claim.assignedVerifier &&
      claim.assignedVerifier !== "0x0000000000000000000000000000000000000000"
    ) {
      addresses.add(claim.assignedVerifier.toLowerCase());
    }
  });

  const now = new Date().toISOString();
  return [...addresses].map((addressKey) => {
    const catalog = DEV_USERS.find((user) => user.address.toLowerCase() === addressKey);
    const role = catalog?.role ?? rolesByAddress.get(addressKey) ?? "customer";
    const label =
      role === "admin"
        ? "Admin"
        : role === "insurer"
          ? "Insurer"
          : role === "verifier"
            ? "Verifier"
            : "Customer";
    const displayName = catalog?.name ?? `Chain ${label} ${addressKey.slice(2, 6)}`;
    const claimsHandled =
      role === "verifier"
        ? claims.filter((claim) => claim.assignedVerifier.toLowerCase() === addressKey).length
        : role === "insurer"
          ? policies.filter((policy) => policy.issuer.toLowerCase() === addressKey).length
          : undefined;
    return {
      id: userIdForAddress(addressKey),
      name: displayName,
      email: catalog?.email ?? `${addressKey.slice(2, 10)}@chain.local`,
      role,
      walletAddress: addressKey,
      organization: catalog?.organization ?? "Local Hardhat network",
      status: "active",
      joinedAt: now,
      lastActiveAt: now,
      claimsHandled,
      avatarAccent: catalog?.avatarAccent ?? "#38bdf8",
    } satisfies User;
  });
}

function buildPolicy(
  policy: RawPolicy,
  users: User[],
  userByAddress: Map<string, User>,
  events: RawChainEvent[],
  metadata: MetadataStore,
): Policy {
  const id = String(policy.id);
  const type = (POLICY_TYPE_FROM_CONTRACT[Number(policy.policyType)] ?? "property") as PolicyType;
  const status = (POLICY_STATUS_FROM_CONTRACT[Number(policy.status)] ?? "pending") as PolicyStatus;
  const holder = policy.holder.toLowerCase();
  const issuer = policy.issuer.toLowerCase();
  const customer = userByAddress.get(holder);
  const insurer = userByAddress.get(issuer);
  const coverageAmount = usdcToDollars(policy.coverageAmount);
  const startDate = secondsToIso(policy.startDate);
  const issuedAt = secondsToIso(policy.issuedAt);
  const defaultPolicyNumber = `CC-${type.slice(0, 2).toUpperCase()}-${new Date(issuedAt).getUTCFullYear()}-${id.padStart(4, "0")}`;
  const defaultCustomerName = displayNameFor(holder, users, customer?.name);
  const defaultInsurerName = displayNameFor(issuer, users, insurer?.name);
  const meta = metadata.get("policy", id, {
    assetDescription: `${TYPE_LABELS[type]} coverage policy #${id}`,
    deductible: Math.round(coverageAmount * 0.02),
    policyNumber: defaultPolicyNumber,
    customerName: defaultCustomerName,
    insurerName: defaultInsurerName,
  });
  const issuance = events.find(
    (event) => event.eventName === "PolicyIssued" && argString(event.args, "id") === id,
  );

  return {
    id,
    policyNumber: String(meta.policyNumber ?? defaultPolicyNumber),
    type,
    status,
    customerId: userIdForAddress(holder),
    customerName: String(meta.customerName ?? defaultCustomerName),
    insurerId: userIdForAddress(issuer),
    insurerName: String(meta.insurerName ?? defaultInsurerName),
    coverageAmount,
    premium: usdcToDollars(policy.premium),
    deductible: Number(meta.deductible) || 0,
    currency: "USD",
    startDate,
    endDate: secondsToIso(policy.endDate),
    assetDescription: String(meta.assetDescription),
    hash: policy.termsHash,
    txHash: issuance?.transactionHash ?? "",
    createdAt: issuedAt,
  };
}

function buildClaim(
  claim: RawClaim,
  rawPolicyById: Map<string, RawPolicy>,
  userByAddress: Map<string, User>,
  events: RawChainEvent[],
  metadata: MetadataStore,
): Claim {
  const id = String(claim.id);
  const policyId = String(claim.policyId);
  const policy = rawPolicyById.get(policyId);
  const policyType = (POLICY_TYPE_FROM_CONTRACT[Number(policy?.policyType ?? 3)] ??
    "property") as PolicyType;
  const status = (CLAIM_STATUS_FROM_CONTRACT[Number(claim.status)] ?? "submitted") as ClaimStatus;
  const claimant = claim.claimant.toLowerCase();
  const claimantUser = userByAddress.get(claimant);
  const insurerAddress = (policy?.issuer ?? "").toLowerCase();
  const insurerUser = userByAddress.get(insurerAddress);
  const submittedAt = secondsToIso(claim.submittedAt);
  const updatedAt = claim.updatedAt > BigInt(0) ? secondsToIso(claim.updatedAt) : submittedAt;
  const policyNumber = policy
    ? `CC-${policyType.slice(0, 2).toUpperCase()}-${new Date(secondsToIso(policy.issuedAt)).getUTCFullYear()}-${policyId.padStart(4, "0")}`
    : `Policy #${policyId}`;
  const incidentDate = new Date(new Date(submittedAt).getTime() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const fraudScore = 6 + (Number.parseInt(claim.incidentHash.slice(2, 6), 16) % 29);
  const claimEvents = events.filter((event) => argString(event.args, "claimId") === id);
  const submission = claimEvents.find((event) => event.eventName === "ClaimSubmitted");
  const defaultClaimNumber = `CLM-${new Date(submittedAt).getUTCFullYear()}-${String(2400 + Number(id)).padStart(4, "0")}`;
  const meta: Record<string, unknown> = metadata.get("claim", id, {
    claimNumber: defaultClaimNumber,
    description: `On-chain ${TYPE_LABELS[policyType].toLowerCase()} claim #${id}`,
    location: "Local Hardhat network",
    incidentDate,
    fraudScore,
  });
  const documents = buildDocuments(claim, policyType, status, submittedAt, meta);
  const timeline = buildTimeline(claim, claimant, userByAddress, claimEvents, status);

  const verifierAddress = claim.assignedVerifier.toLowerCase();
  const verifierUser = userByAddress.get(verifierAddress);
  const hasReport =
    claim.reportHash !== "0x0000000000000000000000000000000000000000000000000000000000000000";
  const storedReport =
    meta.verifierReport &&
    typeof meta.verifierReport === "object" &&
    !Array.isArray(meta.verifierReport)
      ? (meta.verifierReport as Record<string, unknown>)
      : undefined;
  const verifierReport: VerifierReport | undefined = hasReport
    ? storedReport
      ? {
          id: String(storedReport.id ?? `${id}:report`),
          claimId: id,
          verifiedBy: String(storedReport.verifiedBy ?? verifierAddress),
          verifierName: String(
            storedReport.verifierName ??
              displayNameFor(verifierAddress, [...userByAddress.values()], verifierUser?.name),
          ),
          verifiedAt: String(storedReport.verifiedAt ?? updatedAt),
          checklist: Array.isArray(storedReport.checklist)
            ? (storedReport.checklist as VerifierChecklistItem[])
            : VERIFIER_CHECKLIST_TEMPLATE.map((item) => ({
                id: item.id,
                label: item.label,
                passed: true,
              })),
          recommendation:
            storedReport.recommendation === "reject" ||
            storedReport.recommendation === "needs_info" ||
            storedReport.recommendation === "approve"
              ? storedReport.recommendation
              : status === "rejected"
                ? "reject"
                : "approve",
          comments: String(storedReport.comments ?? "Verifier report recorded on-chain."),
          confidence: Number(storedReport.confidence ?? claim.confidence),
        }
      : {
          id: `${id}:report`,
          claimId: id,
          verifiedBy: verifierAddress,
          verifierName: displayNameFor(
            verifierAddress,
            [...userByAddress.values()],
            verifierUser?.name,
          ),
          verifiedAt:
            claimEvents.find((event) => event.eventName === "EvidenceVerified")?.timestamp ??
            updatedAt,
          checklist: VERIFIER_CHECKLIST_TEMPLATE.map((item) => ({
            id: item.id,
            label: item.label,
            passed: true,
          })),
          recommendation: status === "rejected" ? "reject" : "approve",
          comments: "Verifier report recorded on-chain.",
          confidence: Number(claim.confidence),
        }
    : undefined;

  return {
    id,
    claimNumber: String(meta.claimNumber ?? defaultClaimNumber),
    policyId,
    policyNumber,
    policyType,
    customerId: userIdForAddress(claimant),
    customerName: displayNameFor(claimant, [...userByAddress.values()], claimantUser?.name),
    insurerId: userIdForAddress(insurerAddress),
    insurerName: displayNameFor(insurerAddress, [...userByAddress.values()], insurerUser?.name),
    amount: usdcToDollars(claim.claimedAmount),
    currency: "USD",
    status,
    incidentDate: String(meta.incidentDate),
    submittedAt,
    updatedAt,
    description: String(meta.description),
    location: String(meta.location),
    documents,
    timeline,
    verifierId:
      verifierAddress && verifierAddress !== "0x0000000000000000000000000000000000000000"
        ? userIdForAddress(verifierAddress)
        : undefined,
    verifierReport,
    fraudScore: Number(meta.fraudScore) || fraudScore,
    txHash: submission?.transactionHash ?? "",
    decisionReason:
      status === "approved" || status === "rejected"
        ? String(meta.decisionReason ?? "Decision recorded on-chain.")
        : undefined,
    infoRequest:
      status === "info_requested"
        ? String(meta.infoRequest ?? "Additional information requested on-chain.")
        : undefined,
    settlementDays:
      status === "paid"
        ? Math.max(
            0,
            Math.round(
              (new Date(updatedAt).getTime() - new Date(submittedAt).getTime()) / 86_400_000,
            ),
          )
        : undefined,
  };
}

function buildDocuments(
  claim: RawClaim,
  policyType: PolicyType,
  status: ClaimStatus,
  submittedAt: string,
  meta: Record<string, unknown>,
): Document[] {
  const documentTypes: DocumentType[] = ["invoice", "medical_report", "photo", "other"];
  const storedDocs = Array.isArray(meta.documents)
    ? meta.documents.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object" && !Array.isArray(item),
      )
    : [];
  const verifiedHashes = new Set(
    Array.isArray(meta.verifiedDocumentHashes)
      ? meta.verifiedDocumentHashes.map(String)
      : [],
  );
  const allVerified = !["submitted", "under_verification", "info_requested"].includes(status);

  return (claim.documentHashes ?? []).map((hash, index) => {
    const hashValue = String(hash);
    const stored =
      storedDocs.find((item) => String(item.hash ?? item.ipfsHash ?? "") === hashValue) ??
      storedDocs[index];
    const defaultType = documentTypes[index % documentTypes.length];
    const type =
      stored && documentTypes.includes(stored.type as DocumentType)
        ? (stored.type as DocumentType)
        : defaultType;
    const uploadedBy =
      stored?.uploadedBy === "verifier" || stored?.uploadedBy === "system"
        ? stored.uploadedBy
        : "policyholder";

    return {
      id: String(stored?.id ?? `${claim.id}:doc:${index + 1}`),
      name: String(stored?.name ?? `${TYPE_LABELS[policyType]} evidence ${index + 1}`),
      type,
      size: Number(stored?.size) || 0,
      mimeType: String(
        stored?.mimeType ?? (type === "photo" ? "image/jpeg" : "application/pdf"),
      ),
      ipfsHash: hashValue,
      contentHash: hashValue,
      uploadedAt: String(stored?.uploadedAt ?? submittedAt),
      verifiedOnChain: allVerified || verifiedHashes.has(hashValue),
      uploadedBy,
    };
  });
}

function buildTimeline(
  claim: RawClaim,
  claimant: string,
  userByAddress: Map<string, User>,
  events: RawChainEvent[],
  status: ClaimStatus,
): TimelineStep[] {
  const timeline = events
    .filter((event) => STATUS_EVENT_TO_CLAIM_STATUS[event.eventName])
    .map((event) => {
      const stepStatus = STATUS_EVENT_TO_CLAIM_STATUS[event.eventName];
      const actor = eventActor(event);
      return {
        status: stepStatus,
        label: TIMELINE_LABELS[stepStatus],
        actor,
        actorName: displayNameFor(
          actor,
          [...userByAddress.values()],
          userByAddress.get(actor)?.name,
        ),
        timestamp: event.timestamp,
        note: timelineNote(event),
        txHash: event.transactionHash,
      } satisfies TimelineStep;
    });

  if (timeline.length === 0) {
    const actor = claimant.toLowerCase();
    return [
      {
        status,
        label: TIMELINE_LABELS[status],
        actor,
        actorName: displayNameFor(
          actor,
          [...userByAddress.values()],
          userByAddress.get(actor)?.name,
        ),
        timestamp: secondsToIso(claim.submittedAt),
        txHash: "",
      },
    ];
  }

  return timeline;
}

function timelineNote(event: RawChainEvent): string | undefined {
  if (event.eventName === "ClaimSubmitted") {
    const count = Array.isArray(event.args.documentHashes) ? event.args.documentHashes.length : 0;
    return `${count} document(s) anchored on-chain.`;
  }
  if (event.eventName === "ClaimApproved") {
    const amount = event.args.approvedAmount;
    return typeof amount === "bigint" ? `Approved ${usdcToDollars(amount)} USD.` : undefined;
  }
  return undefined;
}

function eventActor(event: RawChainEvent): string {
  const keys = ["actor", "verifier", "claimant", "requestedBy", "insurer", "assignedBy"];
  for (const key of keys) {
    const value = event.args[key];
    if (typeof value === "string") return value.toLowerCase();
  }
  return "";
}

export function userIdForAddress(address: string): string {
  return `wallet:${address.toLowerCase()}`;
}

export function normalizeAddress(value: string): string {
  const trimmed = value.trim().toLowerCase();
  return trimmed.startsWith("wallet:") ? trimmed.slice("wallet:".length) : trimmed;
}

export function displayNameFor(address: string, users: User[], fallback?: string): string {
  if (fallback) return fallback;
  const normalized = address.toLowerCase();
  const user = users.find((item) => item.walletAddress.toLowerCase() === normalized);
  if (user) return user.name;
  if (!normalized || normalized === "0x0000000000000000000000000000000000000000") {
    return "Unassigned";
  }
  return `Chain account ${normalized.slice(0, 6)}...${normalized.slice(-4)}`;
}

export function buildPayouts(snapshot: ChainSnapshot): Payout[] {
  return snapshot.claims
    .filter((claim) => claim.status === "approved" || claim.status === "paid")
    .map((claim) => {
      const raw = snapshot.rawClaimById.get(claim.id);
      const amount =
        raw && raw.approvedAmount > BigInt(0) ? usdcToDollars(raw.approvedAmount) : claim.amount;
      return {
        id: `payout:${claim.id}`,
        claimId: claim.id,
        claimNumber: claim.claimNumber,
        customerId: claim.customerId,
        customerName: claim.customerName,
        amount,
        currency: claim.currency,
        status: claim.status === "paid" ? "paid" : "pending",
        method: "usdc",
        createdAt: claim.updatedAt,
        paidAt: claim.status === "paid" ? claim.updatedAt : undefined,
        txHash: claim.txHash,
      } satisfies Payout;
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function buildAuditEvents(snapshot: ChainSnapshot): AuditEvent[] {
  const users = snapshot.users;
  return snapshot.rawEvents
    .map((event) => {
      const actor = auditActor(event);
      const to = auditRecipient(event, actor);
      const claimId = argString(event.args, "claimId");
      const policyId =
        argString(event.args, "policyId") ??
        (event.eventName.startsWith("Policy") || event.eventName === "CoverageConsumed"
          ? argString(event.args, "id")
          : undefined);
      return {
        id: `${event.transactionHash}:${event.logIndex}`,
        eventName: event.eventName,
        txHash: event.transactionHash,
        blockNumber: event.blockNumber,
        actor,
        actorName: displayNameFor(actor, users, snapshot.userByAddress.get(actor)?.name),
        claimId,
        policyId,
        timestamp: event.timestamp,
        gasUsed: event.gasUsed,
        status: "confirmed",
        from: actor,
        to,
        valueEth: 0,
      } satisfies AuditEvent;
    })
    .sort((a, b) => {
      const time = new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      if (time !== 0) return time;
      return b.blockNumber - a.blockNumber;
    });
}

function auditActor(event: RawChainEvent): string {
  const keys = [
    "account",
    "claimant",
    "assignedBy",
    "verifier",
    "requestedBy",
    "insurer",
    "actor",
    "issuer",
  ];
  for (const key of keys) {
    const value = event.args[key];
    if (typeof value === "string") return value.toLowerCase();
  }
  return "";
}

function auditRecipient(event: RawChainEvent, actor: string): string {
  const keys = ["to", "holder", "verifier", "claimant", "account"];
  for (const key of keys) {
    const value = event.args[key];
    if (typeof value === "string") return value.toLowerCase();
  }
  return actor;
}

export function argString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "number") return String(value);
  if (typeof value === "string") return value;
  return undefined;
}

export function assertFound<T>(value: T | undefined, message: string): T {
  if (!value) throw new ServiceError(message, "NOT_FOUND");
  return value;
}

