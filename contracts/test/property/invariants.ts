import hre from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import type { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import type { ClaimRegistry, MockUSDC, PayoutVault, PolicyRegistry, RoleManager } from "../../typechain-types";

const { ethers } = hre;

const PolicyStatus = { Active: 0, Pending: 1, Expired: 2, Lapsed: 3 } as const;
const ClaimStatus = {
  Submitted: 0,
  UnderVerification: 1,
  InfoRequested: 2,
  Verified: 3,
  Approved: 4,
  Rejected: 5,
  Paid: 6,
} as const;

const CLAIM_STATUS_NAMES = [
  "Submitted",
  "UnderVerification",
  "InfoRequested",
  "Verified",
  "Approved",
  "Rejected",
  "Paid",
] as const;

const ACTION_TYPES = [
  "issuePolicy",
  "suspendPolicy",
  "reactivatePolicy",
  "cancelPolicy",
  "markExpired",
  "timeTravel",
  "submitClaim",
  "assignVerifier",
  "claimForVerification",
  "verifyClaim",
  "flagClaim",
  "requestInfo",
  "respondToInfo",
  "approveClaim",
  "rejectClaim",
  "depositFunds",
  "withdrawFunds",
  "settleClaim",
  "pause",
  "unpause",
] as const;

const POLICY_TRANSITIONS: Record<number, number[]> = {
  [PolicyStatus.Active]: [PolicyStatus.Active, PolicyStatus.Pending, PolicyStatus.Expired, PolicyStatus.Lapsed],
  [PolicyStatus.Pending]: [PolicyStatus.Pending, PolicyStatus.Active, PolicyStatus.Expired, PolicyStatus.Lapsed],
  [PolicyStatus.Expired]: [PolicyStatus.Expired],
  [PolicyStatus.Lapsed]: [PolicyStatus.Lapsed],
};

const CLAIM_TRANSITIONS: Record<number, number[]> = {
  [ClaimStatus.Submitted]: [ClaimStatus.Submitted, ClaimStatus.UnderVerification],
  [ClaimStatus.UnderVerification]: [ClaimStatus.UnderVerification, ClaimStatus.Verified, ClaimStatus.InfoRequested],
  [ClaimStatus.InfoRequested]: [ClaimStatus.InfoRequested, ClaimStatus.UnderVerification],
  [ClaimStatus.Verified]: [ClaimStatus.Verified, ClaimStatus.Approved, ClaimStatus.Rejected, ClaimStatus.InfoRequested],
  [ClaimStatus.Approved]: [ClaimStatus.Approved, ClaimStatus.Paid],
  [ClaimStatus.Rejected]: [ClaimStatus.Rejected],
  [ClaimStatus.Paid]: [ClaimStatus.Paid],
};

const ADMIN_INDEX = 0;
const INSURER_INDICES = [1, 2] as const;
const VERIFIER_INDICES = [3, 4, 5] as const;
const CUSTOMER_INDICES = [6, 7, 8, 9] as const;

type Deployment = {
  admin: SignerWithAddress;
  insurers: SignerWithAddress[];
  verifiers: SignerWithAddress[];
  customers: SignerWithAddress[];
  accounts: SignerWithAddress[];
  rm: RoleManager;
  pr: PolicyRegistry;
  cr: ClaimRegistry;
  usdc: MockUSDC;
  vault: PayoutVault;
  start: number;
};

type PolicySnapshot = {
  id: number;
  issuer: string;
  holder: string;
  coverageAmount: bigint;
  coverageUsed: bigint;
  status: number;
  startDate: bigint;
  endDate: bigint;
};

type ClaimSnapshot = {
  id: number;
  policyId: number;
  claimant: string;
  claimedAmount: bigint;
  approvedAmount: bigint;
  status: number;
  documentHashes: string[];
  assignedVerifier: string;
  submittedAt: bigint;
  paidTokens: bigint;
  everPaid: boolean;
};

type World = Deployment & {
  policies: Map<number, PolicySnapshot>;
  claims: Map<number, ClaimSnapshot>;
  totalDeposited: bigint;
  totalWithdrawn: bigint;
  insurerDeposits: Map<string, bigint>;
  insurerWithdrawals: Map<string, bigint>;
  insurerPaid: Map<string, bigint>;
  snapshotId: string;
  oldStatuses: Map<number, number>;
  oldPolicyStatuses: Map<number, number>;
  documentOwners: Map<string, number>;
  outstandingApproved: Map<string, bigint>;
  tokenBalances: Map<string, bigint>;
  insurerBalances: Map<string, bigint>;
  withdrawnTo: Map<string, bigint>;
  vaultTokenBalance: bigint;
  vaultTotal: bigint;
  isPaused: boolean;
  now: bigint;
  releasedHashes: Set<string>;
  underfundedClaims: Set<number>;
  seenStatuses: Map<number, Set<number>>;
};

type Action =
  | { type: "issuePolicy"; actor: number; holder: number; amount: bigint; premium: bigint; startOffset: number; endOffset: number }
  | { type: "suspendPolicy" | "reactivatePolicy" | "cancelPolicy" | "markExpired"; actor: number; id: number }
  | { type: "timeTravel"; seconds: number }
  | { type: "submitClaim"; actor: number; policyId: number; amount: bigint; docCount: number; docStart: number; documents?: string[] }
  | { type: "assignVerifier"; actor: number; claimId: number; verifier: number }
  | { type: "claimForVerification"; actor: number; claimId: number }
  | { type: "verifyClaim" | "flagClaim"; actor: number; claimId: number; confidence: number; useZeroReport: boolean }
  | { type: "requestInfo"; actor: number; claimId: number; useZeroNote: boolean }
  | { type: "respondToInfo"; actor: number; claimId: number; docCount: number; docStart: number; documents?: string[] }
  | { type: "approveClaim"; actor: number; claimId: number; amount: bigint; useZeroReason: boolean }
  | { type: "rejectClaim"; actor: number; claimId: number; useZeroReason: boolean }
  | { type: "depositFunds"; actor: number; amount: bigint }
  | { type: "withdrawFunds"; actor: number; amount: bigint; to: number }
  | { type: "settleClaim"; actor: number; claimId: number }
  | { type: "pause" | "unpause"; actor: number };

type ActionType = Action["type"];
type Rng = () => number;

type Stats = {
  generated: number;
  successful: number;
  successesByType: Record<string, number>;
  statusReached: Record<number, number>;
  duplicateDocumentReverts: number;
  rejectResubmissions: number;
  approvalsAfterPolicyExpiry: number;
  underfundedThenSettled: number;
};

const IDENTITY_POOL = Array.from({ length: 200 }, (_, i) => ethers.id(`property-doc-${i}`));
const HASH = (n: number) => ethers.id(`property-hash-${n}`);

function mulberry32(seed: number): Rng {
  let value = seed >>> 0;
  return function () {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function randBigInt(rng: Rng, min: number | bigint, max: number | bigint): bigint {
  const low = Number(min);
  const high = Number(max);
  return BigInt(randInt(rng, low, high));
}

function minBig(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

function pick<T>(rng: Rng, values: readonly T[]): T | undefined {
  if (values.length === 0) return undefined;
  return values[randInt(rng, 0, values.length - 1)];
}

function shuffle<T>(rng: Rng, values: readonly T[]): T[] {
  const copy = [...values];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randInt(rng, 0, i);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

function weightedPick<T>(rng: Rng, items: Array<{ value: T; weight: number }>): T | undefined {
  const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  if (total <= 0) return undefined;
  let cursor = rng() * total;
  for (const item of items) {
    if (item.weight <= 0) continue;
    if (cursor < item.weight) return item.value;
    cursor -= item.weight;
  }
  const nonZero = items.filter((item) => item.weight > 0);
  return nonZero.length > 0 ? nonZero[nonZero.length - 1].value : undefined;
}

function accountIndex(world: World, address: string): number {
  return world.accounts.findIndex((account) => account.address.toLowerCase() === address.toLowerCase());
}

function claimsWithStatus(world: World, status: number): ClaimSnapshot[] {
  return [...world.claims.values()].filter((claim) => claim.status === status);
}

function policiesWithStatus(world: World, status: number): PolicySnapshot[] {
  return [...world.policies.values()].filter((policy) => policy.status === status);
}

function policyRemaining(policy: PolicySnapshot): bigint {
  return policy.coverageAmount - policy.coverageUsed;
}

function policyIsActiveAt(policy: PolicySnapshot, now: bigint): boolean {
  return policy.status === PolicyStatus.Active && now >= policy.startDate && now <= policy.endDate;
}

function vaultBalance(world: World, address: string): bigint {
  return world.insurerBalances.get(address) ?? 0n;
}

function outstandingFor(world: World, address: string): bigint {
  return world.outstandingApproved.get(address) ?? 0n;
}

function freeBalance(world: World, address: string): bigint {
  const balance = vaultBalance(world, address);
  const outstanding = outstandingFor(world, address);
  return balance > outstanding ? balance - outstanding : 0n;
}

function tokenBalance(world: World, address: string): bigint {
  return world.tokenBalances.get(address) ?? 0n;
}

function liveDocumentHashes(world: World): string[] {
  return [...world.documentOwners.entries()]
    .filter(([, owner]) => owner !== 0)
    .map(([hash]) => hash);
}

function freeDocumentHashes(world: World): string[] {
  return IDENTITY_POOL.filter((hash) => (world.documentOwners.get(hash) ?? 0) === 0);
}

function chooseDocuments(world: World, rng: Rng, count: number, preferReleased: boolean): string[] {
  const released = [...world.releasedHashes].filter((hash) => (world.documentOwners.get(hash) ?? 0) === 0);
  const free = freeDocumentHashes(world).filter((hash) => !released.includes(hash));
  const selected: string[] = [];

  if (preferReleased && released.length > 0 && rng() < 0.8) {
    const wanted = Math.min(count, released.length);
    for (const hash of shuffle(rng, released).slice(0, wanted)) selected.push(hash);
  }
  for (const hash of shuffle(rng, free)) {
    if (selected.length >= count) break;
    selected.push(hash);
  }
  return selected;
}

function policyIssuerIndex(world: World, policy: PolicySnapshot): number {
  const index = accountIndex(world, policy.issuer);
  return index >= 0 ? index : ADMIN_INDEX;
}

function claimPolicy(world: World, claim: ClaimSnapshot): PolicySnapshot | undefined {
  return world.policies.get(claim.policyId);
}

function claimSettleable(world: World, claim: ClaimSnapshot): boolean {
  if (world.isPaused) return false;
  if (claim.status !== ClaimStatus.Approved) return false;
  const policy = claimPolicy(world, claim);
  if (!policy) return false;
  if (vaultBalance(world, policy.issuer) < claim.approvedAmount) return false;
  if (world.vaultTokenBalance < claim.approvedAmount) return false;
  return true;
}

function buildIssuePolicy(world: World, rng: Rng, valid: boolean): Action | undefined {
  if (valid) {
    const actor = pick(rng, INSURER_INDICES);
    const holder = pick(rng, CUSTOMER_INDICES);
    if (actor === undefined || holder === undefined) return undefined;
    const short = rng() < 0.35;
    return {
      type: "issuePolicy",
      actor,
      holder,
      amount: randBigInt(rng, 500, 3000),
      premium: randBigInt(rng, 0, 100),
      startOffset: -randInt(rng, 0, 200),
      endOffset: short ? randInt(rng, 150, 500) : randInt(rng, 600, 3000),
    };
  }
  const actor = pick(rng, [ADMIN_INDEX, ...CUSTOMER_INDICES] as const) ?? ADMIN_INDEX;
  const holder = pick(rng, CUSTOMER_INDICES);
  if (holder === undefined) return undefined;
  return {
    type: "issuePolicy",
    actor,
    holder,
    amount: rng() < 0.5 ? 0n : randBigInt(rng, 500, 3000),
    premium: 0n,
    startOffset: 0,
    endOffset: rng() < 0.5 ? -10 : randInt(rng, 100, 1000),
  };
}

function buildPolicyStatus(world: World, rng: Rng, type: "suspendPolicy" | "reactivatePolicy" | "cancelPolicy" | "markExpired", valid: boolean): Action | undefined {
  if (world.policies.size === 0) return undefined;
  const all = [...world.policies.values()];
  if (valid) {
    let candidates: PolicySnapshot[] = [];
    if (type === "suspendPolicy" || type === "cancelPolicy") {
      candidates = all.filter((policy) => policy.status === PolicyStatus.Active);
    } else if (type === "reactivatePolicy") {
      candidates = all.filter((policy) => policy.status === PolicyStatus.Pending && world.now < policy.endDate);
    } else {
      candidates = all.filter((policy) => (policy.status === PolicyStatus.Active || policy.status === PolicyStatus.Pending) && world.now > policy.endDate);
    }
    const policy = pick(rng, candidates);
    if (!policy) return undefined;
    const actor = type === "markExpired" ? pick(rng, [ADMIN_INDEX, ...INSURER_INDICES, ...CUSTOMER_INDICES] as const) ?? ADMIN_INDEX : policyIssuerIndex(world, policy);
    return { type, actor, id: policy.id };
  }
  const policy = pick(rng, all);
  if (!policy) return undefined;
  // Deliberately use a customer caller; policy status changes require issuer or admin.
  return { type, actor: CUSTOMER_INDICES[0], id: policy.id };
}

function buildTimeTravel(world: World, rng: Rng): Action {
  const verified = claimsWithStatus(world, ClaimStatus.Verified);
  const under = claimsWithStatus(world, ClaimStatus.UnderVerification);
  const pending = [...verified, ...under]
    .map((claim) => claimPolicy(world, claim))
    .filter((policy): policy is PolicySnapshot => policy !== undefined && world.now <= policy.endDate);
  if (pending.length > 0 && rng() < 0.7) {
    const target = pick(rng, pending) as PolicySnapshot;
    return { type: "timeTravel", seconds: Math.max(1, Number(target.endDate - world.now + 1n)) };
  }
  return { type: "timeTravel", seconds: randInt(rng, 1, 600) };
}

function buildSubmitClaim(world: World, rng: Rng, valid: boolean): Action | undefined {
  const active = [...world.policies.values()].filter(
    (policy) => policyIsActiveAt(policy, world.now) && policyRemaining(policy) > 0n,
  );
  const policy = pick(rng, active);
  if (!policy) return undefined;
  const holderIndex = accountIndex(world, policy.holder);
  if (holderIndex < 0) return undefined;
  const remaining = policyRemaining(policy);
  const maxAmount = Number(minBig(remaining, 2000n));

  if (valid) {
    const count = randInt(rng, 1, 3);
    const docs = chooseDocuments(world, rng, count, world.releasedHashes.size > 0);
    if (docs.length === 0) return undefined;
    return {
      type: "submitClaim",
      actor: holderIndex,
      policyId: policy.id,
      amount: randBigInt(rng, 1, maxAmount),
      docCount: docs.length,
      docStart: 0,
      documents: docs,
    };
  }

  const live = liveDocumentHashes(world);
  const duplicate = pick(rng, live);
  if (duplicate !== undefined) {
    const extra = chooseDocuments(world, rng, randInt(rng, 0, 2), false);
    return {
      type: "submitClaim",
      actor: holderIndex,
      policyId: policy.id,
      amount: randBigInt(rng, 1, maxAmount),
      docCount: 1 + extra.length,
      docStart: 0,
      documents: [duplicate, ...extra],
    };
  }

  const wrongActor = pick(rng, CUSTOMER_INDICES.filter((index) => index !== holderIndex));
  if (wrongActor === undefined) return undefined;
  return {
    type: "submitClaim",
    actor: wrongActor,
    policyId: policy.id,
    amount: randBigInt(rng, 1, maxAmount),
    docCount: 1,
    docStart: 0,
    documents: chooseDocuments(world, rng, 1, false),
  };
}

function buildAssignVerifier(world: World, rng: Rng, valid: boolean): Action | undefined {
  const submitted = claimsWithStatus(world, ClaimStatus.Submitted);
  const claim = pick(rng, submitted);
  if (!claim) return undefined;
  const policy = claimPolicy(world, claim);
  if (!policy) return undefined;
  if (valid) {
    const verifier = pick(rng, VERIFIER_INDICES.filter((index) => world.accounts[index].address !== claim.claimant));
    if (verifier === undefined) return undefined;
    return { type: "assignVerifier", actor: policyIssuerIndex(world, policy), claimId: claim.id, verifier };
  }
  const actor = pick(rng, CUSTOMER_INDICES) ?? CUSTOMER_INDICES[0];
  const verifier = pick(rng, VERIFIER_INDICES) ?? VERIFIER_INDICES[0];
  return { type: "assignVerifier", actor, claimId: claim.id, verifier };
}

function buildClaimForVerification(world: World, rng: Rng, valid: boolean): Action | undefined {
  const submitted = claimsWithStatus(world, ClaimStatus.Submitted);
  const claim = pick(rng, submitted);
  if (!claim) return undefined;
  if (valid) {
    const verifier = pick(rng, VERIFIER_INDICES.filter((index) => world.accounts[index].address !== claim.claimant));
    if (verifier === undefined) return undefined;
    return { type: "claimForVerification", actor: verifier, claimId: claim.id };
  }
  const actor = pick(rng, [ADMIN_INDEX, ...CUSTOMER_INDICES] as const) ?? ADMIN_INDEX;
  return { type: "claimForVerification", actor, claimId: claim.id };
}

function buildVerifyOrFlag(world: World, rng: Rng, type: "verifyClaim" | "flagClaim", valid: boolean): Action | undefined {
  const under = claimsWithStatus(world, ClaimStatus.UnderVerification);
  const claim = pick(rng, under);
  if (!claim) return undefined;
  const assignedIndex = accountIndex(world, claim.assignedVerifier);
  if (valid) {
    if (assignedIndex < 0) return undefined;
    return {
      type,
      actor: assignedIndex,
      claimId: claim.id,
      confidence: randInt(rng, 1, 100),
      useZeroReport: false,
    };
  }
  const invalidKind = randInt(rng, 0, 2);
  if (invalidKind === 0 && assignedIndex >= 0) {
    return { type, actor: assignedIndex, claimId: claim.id, confidence: randInt(rng, 1, 100), useZeroReport: true };
  }
  if (invalidKind === 1 && assignedIndex >= 0) {
    return { type, actor: assignedIndex, claimId: claim.id, confidence: 101, useZeroReport: false };
  }
  const actor = pick(rng, CUSTOMER_INDICES) ?? CUSTOMER_INDICES[0];
  return { type, actor, claimId: claim.id, confidence: randInt(rng, 1, 100), useZeroReport: false };
}

function buildRequestInfo(world: World, rng: Rng, valid: boolean): Action | undefined {
  const candidates = [
    ...claimsWithStatus(world, ClaimStatus.UnderVerification),
    ...claimsWithStatus(world, ClaimStatus.Verified),
  ];
  const claim = pick(rng, candidates);
  if (!claim) return undefined;
  const policy = claimPolicy(world, claim);
  const assignedIndex = accountIndex(world, claim.assignedVerifier);
  if (valid) {
    const actor = assignedIndex >= 0 ? assignedIndex : policy ? policyIssuerIndex(world, policy) : ADMIN_INDEX;
    return { type: "requestInfo", actor, claimId: claim.id, useZeroNote: false };
  }
  if (rng() < 0.5) {
    const actor = assignedIndex >= 0 ? assignedIndex : policy ? policyIssuerIndex(world, policy) : ADMIN_INDEX;
    return { type: "requestInfo", actor, claimId: claim.id, useZeroNote: true };
  }
  return {
    type: "requestInfo",
    actor: pick(rng, CUSTOMER_INDICES) ?? CUSTOMER_INDICES[0],
    claimId: claim.id,
    useZeroNote: false,
  };
}

function buildRespondToInfo(world: World, rng: Rng, valid: boolean): Action | undefined {
  const info = claimsWithStatus(world, ClaimStatus.InfoRequested);
  const claim = pick(rng, info);
  if (!claim) return undefined;
  const claimantIndex = accountIndex(world, claim.claimant);
  if (claimantIndex < 0) return undefined;
  if (valid) {
    const remainingSlots = 20 - claim.documentHashes.length;
    if (remainingSlots <= 0) return undefined;
    const count = randInt(rng, 1, Math.min(3, remainingSlots));
    const docs = chooseDocuments(world, rng, count, false);
    if (docs.length === 0) return undefined;
    return { type: "respondToInfo", actor: claimantIndex, claimId: claim.id, docCount: docs.length, docStart: 0, documents: docs };
  }
  const wrongActor = pick(rng, CUSTOMER_INDICES.filter((index) => index !== claimantIndex)) ?? CUSTOMER_INDICES[0];
  return {
    type: "respondToInfo",
    actor: wrongActor,
    claimId: claim.id,
    docCount: 1,
    docStart: 0,
    documents: chooseDocuments(world, rng, 1, false),
  };
}

function buildApprove(world: World, rng: Rng, valid: boolean): Action | undefined {
  const verified = claimsWithStatus(world, ClaimStatus.Verified).filter((claim) => {
    const policy = claimPolicy(world, claim);
    return policy !== undefined && policy.status !== PolicyStatus.Pending && policy.status !== PolicyStatus.Lapsed;
  });
  const claim = pick(rng, verified);
  if (!claim) return undefined;
  const policy = claimPolicy(world, claim);
  if (!policy) return undefined;
  const actor = policyIssuerIndex(world, policy);
  const remaining = policyRemaining(policy);
  if (valid) {
    const maxAmount = Number(minBig(claim.claimedAmount, remaining));
    if (maxAmount <= 0) return undefined;
    return { type: "approveClaim", actor, claimId: claim.id, amount: randBigInt(rng, 1, maxAmount), useZeroReason: false };
  }
  const gap = verified.filter((candidate) => {
    const candidatePolicy = claimPolicy(world, candidate);
    return candidatePolicy !== undefined && policyRemaining(candidatePolicy) < candidate.claimedAmount;
  });
  const target = pick(rng, gap);
  if (target) {
    const targetPolicy = claimPolicy(world, target);
    if (!targetPolicy) return undefined;
    const targetRemaining = policyRemaining(targetPolicy);
    return {
      type: "approveClaim",
      actor: policyIssuerIndex(world, targetPolicy),
      claimId: target.id,
      amount: randBigInt(rng, Number(targetRemaining) + 1, Number(target.claimedAmount)),
      useZeroReason: false,
    };
  }
  return { type: "approveClaim", actor, claimId: claim.id, amount: claim.claimedAmount + 1n, useZeroReason: false };
}

function buildReject(world: World, rng: Rng, valid: boolean): Action | undefined {
  const verified = claimsWithStatus(world, ClaimStatus.Verified);
  const claim = pick(rng, verified);
  if (!claim) return undefined;
  const policy = claimPolicy(world, claim);
  if (!policy) return undefined;
  if (valid) {
    return { type: "rejectClaim", actor: policyIssuerIndex(world, policy), claimId: claim.id, useZeroReason: false };
  }
  return { type: "rejectClaim", actor: pick(rng, CUSTOMER_INDICES) ?? CUSTOMER_INDICES[0], claimId: claim.id, useZeroReason: false };
}

function buildDeposit(world: World, rng: Rng, valid: boolean): Action | undefined {
  if (valid) {
    const funded = world.insurers
      .map((insurer, index) => ({ insurer, index: INSURER_INDICES[index], tokens: tokenBalance(world, insurer.address), vault: vaultBalance(world, insurer.address) }))
      .filter((entry) => entry.tokens > 0n);
    if (funded.length === 0) return undefined;
    funded.sort((a, b) => (a.vault < b.vault ? -1 : a.vault > b.vault ? 1 : 0));
    const chosen = funded[0];
    const outstanding = outstandingFor(world, chosen.insurer.address);
    const desired = chosen.vault < outstanding
      ? outstanding - chosen.vault + randBigInt(rng, 1, 500)
      : randBigInt(rng, 1, 500);
    const amount = minBig(desired, chosen.tokens);
    if (amount <= 0n) return undefined;
    return { type: "depositFunds", actor: chosen.index, amount };
  }
  const actor = pick(rng, [ADMIN_INDEX, ...CUSTOMER_INDICES] as const) ?? ADMIN_INDEX;
  return { type: "depositFunds", actor, amount: randBigInt(rng, 1, 500) };
}

function buildWithdraw(world: World, rng: Rng, valid: boolean): Action | undefined {
  const funded = world.insurers
    .map((insurer, index) => ({ insurer, index: INSURER_INDICES[index], balance: vaultBalance(world, insurer.address) }))
    .filter((entry) => entry.balance > 0n);
  if (valid) {
    const candidates = funded.filter((entry) => freeBalance(world, entry.insurer.address) > 0n);
    const chosen = pick(rng, candidates);
    if (!chosen) return undefined;
    const free = freeBalance(world, chosen.insurer.address);
    return {
      type: "withdrawFunds",
      actor: chosen.index,
      amount: randBigInt(rng, 1, Number(free)),
      to: pick(rng, [...CUSTOMER_INDICES, ...INSURER_INDICES] as const) ?? CUSTOMER_INDICES[0],
    };
  }
  const blocked = funded.filter((entry) => freeBalance(world, entry.insurer.address) < entry.balance);
  const chosen = pick(rng, blocked);
  if (chosen) {
    const free = freeBalance(world, chosen.insurer.address);
    return {
      type: "withdrawFunds",
      actor: chosen.index,
      amount: free + 1n,
      to: CUSTOMER_INDICES[0],
    };
  }
  const actor = pick(rng, [ADMIN_INDEX, ...CUSTOMER_INDICES] as const) ?? ADMIN_INDEX;
  return { type: "withdrawFunds", actor, amount: 1n, to: CUSTOMER_INDICES[0] };
}

function buildSettle(world: World, rng: Rng, valid: boolean): Action | undefined {
  const approved = claimsWithStatus(world, ClaimStatus.Approved);
  if (valid) {
    const candidates = approved.filter((claim) => claimSettleable(world, claim));
    const claim = pick(rng, candidates);
    if (!claim) return undefined;
    const policy = claimPolicy(world, claim);
    if (!policy) return undefined;
    const insurerActors = INSURER_INDICES.filter((index) => world.accounts[index].address !== policy.issuer && vaultBalance(world, world.accounts[index].address) > 0n);
    const actor = pick(rng, insurerActors) ?? pick(rng, [ADMIN_INDEX, ...CUSTOMER_INDICES] as const) ?? ADMIN_INDEX;
    return { type: "settleClaim", actor, claimId: claim.id };
  }
  const claim = pick(rng, approved);
  if (claim) return { type: "settleClaim", actor: pick(rng, CUSTOMER_INDICES) ?? CUSTOMER_INDICES[0], claimId: claim.id };
  const known = pick(rng, [...world.claims.keys()]);
  return { type: "settleClaim", actor: CUSTOMER_INDICES[0], claimId: known ?? 0 };
}

function buildPause(world: World, rng: Rng, valid: boolean): Action {
  if (valid) return { type: world.isPaused ? "unpause" : "pause", actor: ADMIN_INDEX };
  return { type: world.isPaused ? "unpause" : "pause", actor: pick(rng, CUSTOMER_INDICES) ?? CUSTOMER_INDICES[0] };
}

function buildValidAction(world: World, rng: Rng, type: ActionType): Action | undefined {
  switch (type) {
    case "issuePolicy":
      return buildIssuePolicy(world, rng, true);
    case "suspendPolicy":
    case "reactivatePolicy":
    case "cancelPolicy":
    case "markExpired":
      return buildPolicyStatus(world, rng, type, true);
    case "timeTravel":
      return buildTimeTravel(world, rng);
    case "submitClaim":
      return buildSubmitClaim(world, rng, true);
    case "assignVerifier":
      return buildAssignVerifier(world, rng, true);
    case "claimForVerification":
      return buildClaimForVerification(world, rng, true);
    case "verifyClaim":
    case "flagClaim":
      return buildVerifyOrFlag(world, rng, type, true);
    case "requestInfo":
      return buildRequestInfo(world, rng, true);
    case "respondToInfo":
      return buildRespondToInfo(world, rng, true);
    case "approveClaim":
      return buildApprove(world, rng, true);
    case "rejectClaim":
      return buildReject(world, rng, true);
    case "depositFunds":
      return buildDeposit(world, rng, true);
    case "withdrawFunds":
      return buildWithdraw(world, rng, true);
    case "settleClaim":
      return buildSettle(world, rng, true);
    case "pause":
    case "unpause":
      return buildPause(world, rng, true);
  }
}

function buildInvalidAction(world: World, rng: Rng, type: ActionType): Action | undefined {
  switch (type) {
    case "issuePolicy":
      return buildIssuePolicy(world, rng, false);
    case "suspendPolicy":
    case "reactivatePolicy":
    case "cancelPolicy":
    case "markExpired":
      return buildPolicyStatus(world, rng, type, false);
    case "timeTravel":
      return { type: "timeTravel", seconds: randInt(rng, 1, 30) };
    case "submitClaim":
      return buildSubmitClaim(world, rng, false);
    case "assignVerifier":
      return buildAssignVerifier(world, rng, false);
    case "claimForVerification":
      return buildClaimForVerification(world, rng, false);
    case "verifyClaim":
    case "flagClaim":
      return buildVerifyOrFlag(world, rng, type, false);
    case "requestInfo":
      return buildRequestInfo(world, rng, false);
    case "respondToInfo":
      return buildRespondToInfo(world, rng, false);
    case "approveClaim":
      return buildApprove(world, rng, false);
    case "rejectClaim":
      return buildReject(world, rng, false);
    case "depositFunds":
      return buildDeposit(world, rng, false);
    case "withdrawFunds":
      return buildWithdraw(world, rng, false);
    case "settleClaim":
      return buildSettle(world, rng, false);
    case "pause":
    case "unpause":
      return buildPause(world, rng, false);
  }
}

function validWeights(world: World): Array<{ value: ActionType; weight: number }> {
  const submitted = claimsWithStatus(world, ClaimStatus.Submitted).length;
  const under = claimsWithStatus(world, ClaimStatus.UnderVerification).length;
  const verified = claimsWithStatus(world, ClaimStatus.Verified).length;
  const info = claimsWithStatus(world, ClaimStatus.InfoRequested).length;
  const approved = claimsWithStatus(world, ClaimStatus.Approved).length;
  const activePolicies = [...world.policies.values()].filter((policy) => policyIsActiveAt(policy, world.now)).length;
  const overduePolicies = [...world.policies.values()].filter(
    (policy) => (policy.status === PolicyStatus.Active || policy.status === PolicyStatus.Pending) && world.now > policy.endDate,
  ).length;
  const pendingPolicies = policiesWithStatus(world, PolicyStatus.Pending).length;
  const unfunded = claimsWithStatus(world, ClaimStatus.Approved).some((claim) => {
    const policy = claimPolicy(world, claim);
    return policy !== undefined && vaultBalance(world, policy.issuer) < claim.approvedAmount;
  });
  const paused = world.isPaused;

  return [
    { value: "issuePolicy", weight: world.policies.size < 2 ? 14 : activePolicies === 0 ? 10 : 2 },
    { value: "submitClaim", weight: activePolicies > 0 && world.claims.size < 16 ? (world.releasedHashes.size > 0 ? 10 : 7) : 0 },
    { value: "assignVerifier", weight: submitted > 0 ? 8 : 0 },
    { value: "claimForVerification", weight: submitted > 0 ? 3 : 0 },
    { value: "verifyClaim", weight: under > 0 ? 10 : 0 },
    { value: "flagClaim", weight: under > 0 ? 2 : 0 },
    { value: "requestInfo", weight: under + verified > 0 ? 3 : 0 },
    { value: "respondToInfo", weight: info > 0 ? 7 : 0 },
    { value: "approveClaim", weight: verified > 0 ? 12 : 0 },
    { value: "rejectClaim", weight: verified > 0 ? 3 : 0 },
    { value: "depositFunds", weight: paused ? 0 : unfunded ? 8 : 2 },
    { value: "withdrawFunds", weight: paused ? 0 : 2 },
    { value: "settleClaim", weight: paused ? 0 : approved > 0 ? 12 : 0 },
    { value: "timeTravel", weight: 2 },
    { value: "markExpired", weight: overduePolicies > 0 ? 5 : 0 },
    { value: "suspendPolicy", weight: activePolicies > 0 ? 1 : 0 },
    { value: "reactivatePolicy", weight: pendingPolicies > 0 ? 1 : 0 },
    { value: "pause", weight: paused ? 0 : 1 },
    { value: "unpause", weight: paused ? 6 : 0 },
  ];
}

function chooseValidAction(world: World, rng: Rng): Action {
  let weights = validWeights(world);
  for (let attempt = 0; attempt < weights.length + 2; attempt++) {
    const type = weightedPick(rng, weights);
    if (type === undefined) break;
    const action = buildValidAction(world, rng, type);
    if (action) return action;
    weights = weights.filter((item) => item.value !== type);
  }
  return buildTimeTravel(world, rng);
}

function chooseInvalidAction(world: World, rng: Rng): Action | undefined {
  const candidates: Action[] = [];
  const withdraw = buildWithdraw(world, rng, false);
  if (withdraw) candidates.push(withdraw);
  const approve = buildApprove(world, rng, false);
  if (approve) candidates.push(approve);
  const submit = buildSubmitClaim(world, rng, false);
  if (submit) candidates.push(submit);
  if (candidates.length > 0) return pick(rng, candidates);

  for (const type of shuffle(rng, ACTION_TYPES)) {
    const action = buildInvalidAction(world, rng, type);
    if (action) return action;
  }
  return undefined;
}

function chooseAction(world: World, rng: Rng): Action {
  if (rng() < 0.15) {
    const invalid = chooseInvalidAction(world, rng);
    if (invalid) return invalid;
  }
  return chooseValidAction(world, rng);
}

async function deploy(): Promise<Deployment> {
  const signers = await ethers.getSigners();
  const admin = signers[0];
  const insurers = signers.slice(1, 3);
  const verifiers = signers.slice(3, 6);
  const customers = signers.slice(6, 10);
  const accounts = [admin, ...insurers, ...verifiers, ...customers];

  const RoleManager = await ethers.getContractFactory("RoleManager");
  const rm = (await RoleManager.deploy(admin.address)) as RoleManager;
  const INSURER_ROLE = await rm.INSURER_ROLE();
  const VERIFIER_ROLE = await rm.VERIFIER_ROLE();
  for (const insurer of insurers) await (await rm.grantRole(INSURER_ROLE, insurer.address)).wait();
  for (const verifier of verifiers) await (await rm.grantRole(VERIFIER_ROLE, verifier.address)).wait();

  const PolicyRegistry = await ethers.getContractFactory("PolicyRegistry");
  const pr = (await PolicyRegistry.deploy(await rm.getAddress())) as PolicyRegistry;
  const ClaimRegistry = await ethers.getContractFactory("ClaimRegistry");
  const cr = (await ClaimRegistry.deploy(await rm.getAddress(), await pr.getAddress())) as ClaimRegistry;
  await (await pr.connect(admin).setClaimRegistry(await cr.getAddress())).wait();

  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const usdc = (await MockUSDC.deploy(await rm.getAddress())) as MockUSDC;
  const PayoutVault = await ethers.getContractFactory("PayoutVault");
  const vault = (await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await usdc.getAddress())) as PayoutVault;
  await (await cr.connect(admin).setPayoutVault(await vault.getAddress())).wait();

  for (const insurer of insurers) {
    await (await usdc.connect(admin).mint(insurer.address, 10_000_000n)).wait();
    await (await usdc.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256)).wait();
  }
  return { admin, insurers, verifiers, customers, accounts, rm, pr, cr, usdc, vault, start: await time.latest() };
}

function invariantError(invariant: string, detail: string): Error {
  return new Error(`${invariant} violated: ${detail}`);
}

function assertCoverage(world: World) {
  for (const policy of world.policies.values()) {
    if (policy.coverageUsed > policy.coverageAmount) {
      throw invariantError("I1", `policy ${policy.id} used=${policy.coverageUsed} > amount=${policy.coverageAmount}`);
    }
  }
}

function assertDocuments(world: World) {
  const activeByHash = new Map<string, number>();
  for (const claim of world.claims.values()) {
    for (const hash of claim.documentHashes) {
      const owner = world.documentOwners.get(hash) ?? 0;
      if (claim.status === ClaimStatus.Rejected) {
        if (owner === claim.id) throw invariantError("I2", `rejected claim ${claim.id} still owns ${hash}`);
      } else if (owner !== claim.id) {
        throw invariantError("I2", `claim ${claim.id} hash ${hash} owned by ${owner}`);
      }
      if (claim.status !== ClaimStatus.Rejected) activeByHash.set(hash, claim.id);
    }
  }
  for (const [hash, owner] of world.documentOwners) {
    if (owner === 0) continue;
    if (activeByHash.get(hash) !== owner) {
      throw invariantError("I2", `hash ${hash} owned by ${owner} but no active live claim matches`);
    }
  }
}

function assertOutstanding(world: World) {
  for (const insurer of [...world.insurers, ...world.customers, world.admin]) {
    const expected = [...world.claims.values()]
      .filter((claim) => claim.status === ClaimStatus.Approved && world.policies.get(claim.policyId)?.issuer === insurer.address)
      .reduce((sum, claim) => sum + claim.approvedAmount, 0n);
    throwOnMismatch("I3", expected, world.outstandingApproved.get(insurer.address) ?? 0n, `insurer ${insurer.address}`);
  }
}

function assertSolvency(world: World) {
  if (world.vaultTokenBalance < world.vaultTotal) {
    throw invariantError("I4", `vault token=${world.vaultTokenBalance} < insurer balances=${world.vaultTotal}`);
  }
  const paid = [...world.claims.values()]
    .filter((claim) => claim.status === ClaimStatus.Paid)
    .reduce((sum, claim) => sum + claim.approvedAmount, 0n);
  const expected = world.totalDeposited - world.totalWithdrawn - paid;
  throwOnMismatch("I5", expected, world.vaultTotal, "vault conservation");
}

function assertFinalityAndPayments(world: World) {
  for (const claim of world.claims.values()) {
    const previous = world.oldStatuses.get(claim.id);
    if (previous !== undefined && previous !== claim.status) {
      if (previous === ClaimStatus.Rejected || previous === ClaimStatus.Paid) {
        throw invariantError("I6", `terminal claim ${claim.id} moved ${previous} -> ${claim.status}`);
      }
      if (!CLAIM_TRANSITIONS[previous]?.includes(claim.status)) {
        throw invariantError("I7", `claim ${claim.id} moved ${previous} -> ${claim.status}`);
      }
    }
    if (claim.everPaid && claim.status !== ClaimStatus.Paid) {
      throw invariantError("I6", `claim ${claim.id} was paid but status is ${claim.status}`);
    }
  }
  for (const customer of world.customers) {
    const expected = [...world.claims.values()]
      .filter((claim) => claim.claimant === customer.address && claim.status === ClaimStatus.Paid)
      .reduce((sum, claim) => sum + claim.approvedAmount, 0n);
    throwOnMismatch(
      "I6",
      expected + (world.withdrawnTo.get(customer.address) ?? 0n),
      world.tokenBalances.get(customer.address) ?? 0n,
      `tokens paid to ${customer.address}`,
    );
  }
}

function assertPolicyTransitions(world: World) {
  for (const policy of world.policies.values()) {
    const previous = world.oldPolicyStatuses.get(policy.id);
    if (previous !== undefined && previous !== policy.status && !POLICY_TRANSITIONS[previous]?.includes(policy.status)) {
      throw invariantError("I7", `policy ${policy.id} moved ${previous} -> ${policy.status}`);
    }
  }
}

function assertInsurerConservation(world: World) {
  for (const insurer of world.insurers) {
    const expected =
      (world.insurerDeposits.get(insurer.address) ?? 0n) -
      (world.insurerWithdrawals.get(insurer.address) ?? 0n) -
      (world.insurerPaid.get(insurer.address) ?? 0n);
    throwOnMismatch("I8", expected, world.insurerBalances.get(insurer.address) ?? 0n, `insurer ${insurer.address}`);
  }
}

function throwOnMismatch(invariant: string, expected: bigint, actual: bigint, detail: string) {
  if (expected !== actual) throw invariantError(invariant, `${detail}: expected ${expected}, got ${actual}`);
}

async function refresh(world: World) {
  const policyCount = Number(await world.pr.policyCount());
  const nextPolicies = new Map<number, PolicySnapshot>();
  for (let id = 1; id <= policyCount; id++) {
    const p = await world.pr.getPolicy(id);
    nextPolicies.set(id, {
      id,
      issuer: p.issuer,
      holder: p.holder,
      coverageAmount: p.coverageAmount,
      coverageUsed: p.coverageUsed,
      status: Number(p.status),
      startDate: p.startDate,
      endDate: p.endDate,
    });
  }

  const claimCount = Number(await world.cr.claimCount());
  const nextClaims = new Map<number, ClaimSnapshot>();
  const documentOwners = new Map<string, number>();
  for (let id = 1; id <= claimCount; id++) {
    const c = await world.cr.getClaim(id);
    const docs = [...c.documentHashes];
    nextClaims.set(id, {
      id,
      policyId: Number(c.policyId),
      claimant: c.claimant,
      claimedAmount: c.claimedAmount,
      approvedAmount: c.approvedAmount,
      status: Number(c.status),
      documentHashes: docs,
      assignedVerifier: c.assignedVerifier,
      submittedAt: c.submittedAt,
      paidTokens: world.claims.get(id)?.paidTokens ?? 0n,
      everPaid: world.claims.get(id)?.everPaid ?? false,
    });
    for (const hash of docs) documentOwners.set(hash, Number(await world.cr.documentOwner(hash)));
  }

  const outstandingApproved = new Map<string, bigint>();
  for (const account of world.accounts) {
    outstandingApproved.set(account.address, await world.cr.outstandingApproved(account.address));
  }
  const tokenBalances = new Map<string, bigint>();
  for (const account of [...world.customers, ...world.insurers]) {
    tokenBalances.set(account.address, await world.usdc.balanceOf(account.address));
  }
  const insurerBalances = new Map<string, bigint>();
  for (const insurer of world.insurers) {
    insurerBalances.set(insurer.address, await world.vault.insurerBalances(insurer.address));
  }

  world.oldStatuses = new Map([...world.claims].map(([id, claim]) => [id, claim.status]));
  world.oldPolicyStatuses = new Map([...world.policies].map(([id, policy]) => [id, policy.status]));
  world.policies = nextPolicies;
  world.claims = nextClaims;
  world.documentOwners = documentOwners;
  world.outstandingApproved = outstandingApproved;
  world.tokenBalances = tokenBalances;
  world.insurerBalances = insurerBalances;
  world.vaultTokenBalance = await world.usdc.balanceOf(await world.vault.getAddress());
  world.vaultTotal = await world.vault.totalInsurerBalance();
  world.isPaused = await world.vault.paused();
  world.now = BigInt(await time.latest());

  assertCoverage(world);
  assertDocuments(world);
  assertOutstanding(world);
  assertSolvency(world);
  assertFinalityAndPayments(world);
  assertPolicyTransitions(world);
  assertInsurerConservation(world);
}

function markSeenStatuses(world: World) {
  for (const claim of world.claims.values()) {
    let seen = world.seenStatuses.get(claim.id);
    if (!seen) {
      seen = new Set<number>();
      world.seenStatuses.set(claim.id, seen);
    }
    seen.add(claim.status);
  }
}

async function execute(world: World, action: Action, stats: Stats) {
  const signer = "actor" in action ? world.accounts[action.actor] : world.accounts[ADMIN_INDEX];
  switch (action.type) {
    case "issuePolicy": {
      const holder = world.accounts[action.holder];
      const now = await time.latest();
      await (await world.pr.connect(signer).issuePolicy(
        holder.address,
        Math.abs(action.holder) % 4,
        action.amount,
        action.premium,
        now + action.startOffset,
        now + action.endOffset,
        HASH(action.holder + 1),
      )).wait();
      break;
    }
    case "suspendPolicy":
      await (await world.pr.connect(signer).suspendPolicy(action.id)).wait();
      break;
    case "reactivatePolicy":
      await (await world.pr.connect(signer).reactivatePolicy(action.id)).wait();
      break;
    case "cancelPolicy":
      await (await world.pr.connect(signer).cancelPolicy(action.id)).wait();
      break;
    case "markExpired":
      await (await world.pr.connect(signer).markExpired(action.id)).wait();
      break;
    case "timeTravel":
      await time.increase(action.seconds);
      world.now = BigInt(await time.latest());
      break;
    case "submitClaim": {
      const docs = action.documents ?? IDENTITY_POOL.slice(action.docStart, action.docStart + action.docCount);
      await (await world.cr.connect(signer).submitClaim(action.policyId, action.amount, HASH(100 + action.policyId), docs)).wait();
      if (docs.some((hash) => world.releasedHashes.has(hash))) {
        stats.rejectResubmissions++;
        for (const hash of docs) world.releasedHashes.delete(hash);
      }
      break;
    }
    case "assignVerifier": {
      const verifier = world.accounts[action.verifier];
      await (await world.cr.connect(signer).assignVerifier(action.claimId, verifier.address)).wait();
      break;
    }
    case "claimForVerification":
      await (await world.cr.connect(signer).claimForVerification(action.claimId)).wait();
      break;
    case "verifyClaim":
    case "flagClaim": {
      const report = action.useZeroReport ? ethers.ZeroHash : HASH(200 + action.claimId);
      const method = action.type === "verifyClaim" ? "verifyClaim" : "flagClaim";
      await (await world.cr.connect(signer)[method](action.claimId, report, action.confidence)).wait();
      break;
    }
    case "requestInfo":
      await (await world.cr.connect(signer).requestInfo(action.claimId, action.useZeroNote ? ethers.ZeroHash : HASH(300 + action.claimId))).wait();
      break;
    case "respondToInfo": {
      const docs = action.documents ?? IDENTITY_POOL.slice(action.docStart, action.docStart + action.docCount);
      await (await world.cr.connect(signer).respondToInfo(action.claimId, docs)).wait();
      break;
    }
    case "approveClaim": {
      const claim = world.claims.get(action.claimId);
      const policy = claim ? claimPolicy(world, claim) : undefined;
      await (await world.cr.connect(signer).approveClaim(action.claimId, action.amount, action.useZeroReason ? ethers.ZeroHash : HASH(400 + action.claimId))).wait();
      if (claim && policy) {
        if (vaultBalance(world, policy.issuer) < action.amount) world.underfundedClaims.add(action.claimId);
        if (policy.status === PolicyStatus.Expired || world.now > policy.endDate) stats.approvalsAfterPolicyExpiry++;
      }
      break;
    }
    case "rejectClaim": {
      const claim = world.claims.get(action.claimId);
      await (await world.cr.connect(signer).rejectClaim(action.claimId, action.useZeroReason ? ethers.ZeroHash : HASH(500 + action.claimId))).wait();
      if (claim) {
        for (const hash of claim.documentHashes) world.releasedHashes.add(hash);
      }
      break;
    }
    case "depositFunds":
      await (await world.vault.connect(signer).depositFunds(action.amount)).wait();
      world.totalDeposited += action.amount;
      world.insurerDeposits.set(signer.address, (world.insurerDeposits.get(signer.address) ?? 0n) + action.amount);
      break;
    case "withdrawFunds": {
      const balanceBefore = vaultBalance(world, signer.address);
      const outstandingBefore = outstandingFor(world, signer.address);
      const freeBefore = balanceBefore > outstandingBefore ? balanceBefore - outstandingBefore : 0n;
      await (await world.vault.connect(signer).withdrawFunds(action.amount, world.accounts[action.to].address)).wait();
      if (action.amount > freeBefore) {
        throw invariantError("I9", `withdraw ${action.amount} exceeded free balance ${freeBefore} for ${signer.address}`);
      }
      world.totalWithdrawn += action.amount;
      world.insurerWithdrawals.set(signer.address, (world.insurerWithdrawals.get(signer.address) ?? 0n) + action.amount);
      const recipient = world.accounts[action.to].address;
      world.withdrawnTo.set(recipient, (world.withdrawnTo.get(recipient) ?? 0n) + action.amount);
      break;
    }
    case "settleClaim": {
      const claim = world.claims.get(action.claimId);
      const policy = claim ? claimPolicy(world, claim) : undefined;
      const before = new Set([...world.claims].filter(([id, c]) => c.status === ClaimStatus.Paid && id !== action.claimId).map(([id]) => id));
      await (await world.vault.connect(signer).settleClaim(action.claimId)).wait();
      if (claim && policy) {
        world.insurerPaid.set(policy.issuer, (world.insurerPaid.get(policy.issuer) ?? 0n) + claim.approvedAmount);
        if (world.underfundedClaims.has(action.claimId)) stats.underfundedThenSettled++;
      }
      const after = await world.cr.getClaim(action.claimId);
      const previous = world.claims.get(action.claimId);
      if (previous && previous.status !== ClaimStatus.Paid && Number(after.status) === ClaimStatus.Paid && !before.has(action.claimId)) {
        const current = world.claims.get(action.claimId);
        if (current) {
          current.paidTokens = after.approvedAmount;
          current.everPaid = true;
        }
      }
      break;
    }
    case "pause":
      await (await world.vault.connect(signer).pause()).wait();
      break;
    case "unpause":
      await (await world.vault.connect(signer).unpause()).wait();
      break;
  }
}

function isExpectedRevert(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const text = `${error.name}: ${error.message}`;
  return [
    "ClaimNotFound", "PolicyNotFound", "CallerNotHolder", "PolicyInactive", "ZeroClaimedAmount",
    "CoverageExceeded", "ZeroIncidentHash", "InvalidDocumentCount", "ZeroDocumentHash",
    "DuplicateDocumentInCall", "DuplicateDocument", "CallerNotInsurerOrAdmin", "VerifierRoleRequired",
    "ConflictOfInterest", "InvalidStatusTransition", "CallerNotVerifier", "CallerNotAssignedVerifier",
    "InvalidConfidence", "ZeroReportHash", "ZeroNoteHash", "CallerNotClaimant",
    "CallerNotAuthorizedForInfoRequest", "TotalDocumentsExceeded", "CallerNotAdmin", "ZeroPayoutVault",
    "CallerNotPayoutVault", "ZeroApprovedAmount", "ApprovedAmountExceedsClaim", "ZeroReasonHash",
    "CallerNotInsurer", "ZeroRoleManager", "ZeroAmount", "ZeroRecipient", "InsufficientInsurerBalance",
    "ClaimNotSettled", "ClaimNotApproved", "InsufficientVaultLiquidity", "UnsupportedToken",
    "EnforcedPause", "ExpectedPause", "PolicyAlreadyEnded", "InvalidPolicyPeriod", "ZeroCoverageAmount",
    "ZeroHolder", "ZeroTermsHash", "PolicyEnded", "PolicyNotExpired", "PolicyNotConsumable",
    "ClaimSubmissionOutsidePolicyPeriod", "CallerNotIssuerOrAdmin", "CallerNotClaimRegistry", "AdminCannotBeZero",
  ].some((name) => text.includes(name));
}

function isDuplicateDocumentRevert(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return `${error.name}: ${error.message}`.includes("DuplicateDocument");
}

const runs = Number(process.env.PROPERTY_RUNS ?? 60);
const actionsPerRun = 60;
const baseSeed = process.env.PROPERTY_SEED ? Number(process.env.PROPERTY_SEED) : 0x5eed2026;

describe("ClaimChain invariant properties", function () {
  this.timeout(600_000);

  it(`maintains I1-I9 with model-guided action sequences (${runs} runs x ${actionsPerRun} actions)`, async function () {
    const deployment = await deploy();
    const stats: Stats = {
      generated: 0,
      successful: 0,
      successesByType: Object.fromEntries(ACTION_TYPES.map((type) => [type, 0])),
      statusReached: Object.fromEntries(CLAIM_STATUS_NAMES.map((_, index) => [index, 0])),
      duplicateDocumentReverts: 0,
      rejectResubmissions: 0,
      approvalsAfterPolicyExpiry: 0,
      underfundedThenSettled: 0,
    };

    for (let run = 0; run < runs; run++) {
      const seed = baseSeed + run;
      const rng = mulberry32(seed);
      const snapshotId = await ethers.provider.send("evm_snapshot", []);
      try {
        const world: World = {
          ...deployment,
          policies: new Map(),
          claims: new Map(),
          totalDeposited: 0n,
          totalWithdrawn: 0n,
          insurerDeposits: new Map(),
          insurerWithdrawals: new Map(),
          insurerPaid: new Map(),
          snapshotId,
          oldStatuses: new Map(),
          oldPolicyStatuses: new Map(),
          documentOwners: new Map(),
          outstandingApproved: new Map(),
          tokenBalances: new Map(),
          insurerBalances: new Map(),
          withdrawnTo: new Map(),
          vaultTokenBalance: 0n,
          vaultTotal: 0n,
          isPaused: false,
          now: BigInt(deployment.start),
          releasedHashes: new Set(),
          underfundedClaims: new Set(),
          seenStatuses: new Map(),
        };
        await refresh(world);

        for (let step = 0; step < actionsPerRun; step++) {
          const action = chooseAction(world, rng);
          stats.generated++;
          try {
            await execute(world, action, stats);
            stats.successful++;
            stats.successesByType[action.type]++;
            await refresh(world);
            markSeenStatuses(world);
          } catch (error) {
            if (!isExpectedRevert(error)) {
              throw new Error(`unexpected error at run ${run} action ${step} (${action.type}) seed ${seed}: ${(error as Error).message}`);
            }
            if (isDuplicateDocumentRevert(error)) stats.duplicateDocumentReverts++;
          }
        }

        for (const statuses of world.seenStatuses.values()) {
          for (const status of statuses) stats.statusReached[status]++;
        }
      } catch (error) {
        throw new Error(`invariant run ${run} failed with seed ${seed}: ${(error as Error).message}`);
      } finally {
        await ethers.provider.send("evm_revert", [snapshotId]);
      }
    }

    const successRate = stats.generated > 0 ? stats.successful / stats.generated : 0;
    console.log(`property seed=${baseSeed} runs=${runs} actionsPerRun=${actionsPerRun}`);
    console.log(`success rate=${(successRate * 100).toFixed(1)}% (${stats.successful}/${stats.generated})`);
    for (const type of ACTION_TYPES) console.log(`  ${type}: ${stats.successesByType[type]}`);
    for (let status = 0; status < CLAIM_STATUS_NAMES.length; status++) {
      console.log(`  reached ${CLAIM_STATUS_NAMES[status]}: ${stats.statusReached[status]}`);
    }
    console.log(`  duplicateDocumentReverts: ${stats.duplicateDocumentReverts}`);
    console.log(`  rejectResubmissions: ${stats.rejectResubmissions}`);
    console.log(`  approvalsAfterPolicyExpiry: ${stats.approvalsAfterPolicyExpiry}`);
    console.log(`  underfundedThenSettled: ${stats.underfundedThenSettled}`);

    if (successRate < 0.5) throw new Error(`non-vacuity: success rate ${(successRate * 100).toFixed(1)}% < 50%`);
    if (stats.statusReached[ClaimStatus.Approved] < 30) throw new Error(`non-vacuity: approved ${stats.statusReached[ClaimStatus.Approved]} < 30`);
    if (stats.statusReached[ClaimStatus.Paid] < 15) throw new Error(`non-vacuity: paid ${stats.statusReached[ClaimStatus.Paid]} < 15`);
    if (stats.rejectResubmissions < 5) throw new Error(`non-vacuity: reject resubmissions ${stats.rejectResubmissions} < 5`);
    if (stats.underfundedThenSettled < 1) throw new Error(`non-vacuity: underfunded then settled ${stats.underfundedThenSettled} < 1`);
    if (stats.duplicateDocumentReverts < 1) throw new Error(`non-vacuity: duplicate document reverts ${stats.duplicateDocumentReverts} < 1`);
  });
});
