import { expect } from "chai";
import fc from "fast-check";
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
  paidTokens: bigint;
  everPaid: boolean;
};

type World = Deployment & {
  policies: Map<number, PolicySnapshot>;
  claims: Map<number, ClaimSnapshot>;
  totalDeposited: bigint;
  totalWithdrawn: bigint;
  snapshotId: string;
  oldStatuses: Map<number, number>;
  oldPolicyStatuses: Map<number, number>;
  documentOwners: Map<string, number>;
  outstandingApproved: Map<string, bigint>;
  tokenBalances: Map<string, bigint>;
  withdrawnTo: Map<string, bigint>;
  vaultTokenBalance: bigint;
  vaultTotal: bigint;
};

type Action =
  | { type: "issuePolicy"; actor: number; holder: number; amount: bigint; premium: bigint; startOffset: number; endOffset: number }
  | { type: "suspendPolicy" | "reactivatePolicy" | "cancelPolicy" | "markExpired"; actor: number; id: number }
  | { type: "timeTravel"; seconds: number }
  | { type: "submitClaim"; actor: number; policyId: number; amount: bigint; docCount: number; docStart: number }
  | { type: "assignVerifier"; actor: number; claimId: number; verifier: number }
  | { type: "claimForVerification"; actor: number; claimId: number }
  | { type: "verifyClaim" | "flagClaim"; actor: number; claimId: number; confidence: number; useZeroReport: boolean }
  | { type: "requestInfo"; actor: number; claimId: number; useZeroNote: boolean }
  | { type: "respondToInfo"; actor: number; claimId: number; docCount: number; docStart: number }
  | { type: "approveClaim"; actor: number; claimId: number; amount: bigint; useZeroReason: boolean }
  | { type: "rejectClaim"; actor: number; claimId: number; useZeroReason: boolean }
  | { type: "depositFunds"; actor: number; amount: bigint }
  | { type: "withdrawFunds"; actor: number; amount: bigint; to: number }
  | { type: "settleClaim"; actor: number; claimId: number }
  | { type: "pause" | "unpause"; actor: number };

const IDENTITY_POOL = Array.from({ length: 12 }, (_, i) => ethers.id(`property-doc-${i}`));
const HASH = (n: number) => ethers.id(`property-hash-${n}`);

const ACCOUNT = fc.integer({ min: 0, max: 9 });
const SMALL_ID = fc.integer({ min: 1, max: 12 });
const SMALL_ID_WITH_ZERO = fc.integer({ min: 0, max: 13 });
const AMOUNT = fc.integer({ min: 1, max: 2000 }).map((n) => BigInt(n));
const ZERO_OR_AMOUNT = fc.integer({ min: 0, max: 2000 }).map((n) => BigInt(n));
const DOC_COUNT = fc.integer({ min: 1, max: 3 });
const DOC_START = fc.integer({ min: 0, max: IDENTITY_POOL.length - 1 });
const BOOL = fc.boolean();

function actionArb(): fc.Arbitrary<Action> {
  return fc.oneof(
    { weight: 8, arbitrary: fc.record({
      type: fc.constant("issuePolicy" as const),
      actor: ACCOUNT,
      holder: fc.integer({ min: 0, max: 3 }),
      amount: AMOUNT,
      premium: ZERO_OR_AMOUNT,
      startOffset: fc.integer({ min: -100, max: 100 }),
      endOffset: fc.integer({ min: 101, max: 5000 }),
    }) },
    { weight: 4, arbitrary: fc.record({
      type: fc.constantFrom("suspendPolicy" as const, "reactivatePolicy" as const, "cancelPolicy" as const, "markExpired" as const),
      actor: ACCOUNT,
      id: SMALL_ID,
    }) },
    { weight: 3, arbitrary: fc.record({ type: fc.constant("timeTravel" as const), seconds: fc.integer({ min: 1, max: 800 }) }) },
    { weight: 12, arbitrary: fc.record({
      type: fc.constant("submitClaim" as const),
      actor: fc.integer({ min: 0, max: 9 }),
      policyId: SMALL_ID,
      amount: AMOUNT,
      docCount: DOC_COUNT,
      docStart: DOC_START,
    }) },
    { weight: 5, arbitrary: fc.record({ type: fc.constant("assignVerifier" as const), actor: ACCOUNT, claimId: SMALL_ID, verifier: fc.integer({ min: 0, max: 9 }) }) },
    { weight: 5, arbitrary: fc.record({ type: fc.constant("claimForVerification" as const), actor: fc.integer({ min: 0, max: 9 }), claimId: SMALL_ID }) },
    { weight: 6, arbitrary: fc.record({
      type: fc.constantFrom("verifyClaim" as const, "flagClaim" as const),
      actor: fc.integer({ min: 0, max: 9 }),
      claimId: SMALL_ID,
      confidence: fc.integer({ min: 0, max: 110 }),
      useZeroReport: BOOL,
    }) },
    { weight: 5, arbitrary: fc.record({ type: fc.constant("requestInfo" as const), actor: ACCOUNT, claimId: SMALL_ID, useZeroNote: BOOL }) },
    { weight: 4, arbitrary: fc.record({
      type: fc.constant("respondToInfo" as const),
      actor: fc.integer({ min: 0, max: 9 }),
      claimId: SMALL_ID,
      docCount: DOC_COUNT,
      docStart: DOC_START,
    }) },
    { weight: 7, arbitrary: fc.record({
      type: fc.constant("approveClaim" as const),
      actor: ACCOUNT,
      claimId: SMALL_ID,
      amount: ZERO_OR_AMOUNT,
      useZeroReason: BOOL,
    }) },
    { weight: 5, arbitrary: fc.record({ type: fc.constant("rejectClaim" as const), actor: ACCOUNT, claimId: SMALL_ID, useZeroReason: BOOL }) },
    { weight: 8, arbitrary: fc.record({ type: fc.constant("depositFunds" as const), actor: ACCOUNT, amount: AMOUNT }) },
    { weight: 6, arbitrary: fc.record({ type: fc.constant("withdrawFunds" as const), actor: ACCOUNT, amount: AMOUNT, to: ACCOUNT }) },
    { weight: 8, arbitrary: fc.record({ type: fc.constant("settleClaim" as const), actor: ACCOUNT, claimId: SMALL_ID_WITH_ZERO }) },
    { weight: 3, arbitrary: fc.record({ type: fc.constantFrom("pause" as const, "unpause" as const), actor: ACCOUNT }) },
  );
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
        if (owner !== 0) throw invariantError("I2", `rejected claim ${claim.id} still owns ${hash} via ${owner}`);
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

  world.oldStatuses = new Map([...world.claims].map(([id, claim]) => [id, claim.status]));
  world.oldPolicyStatuses = new Map([...world.policies].map(([id, policy]) => [id, policy.status]));
  world.policies = nextPolicies;
  world.claims = nextClaims;
  world.documentOwners = documentOwners;
  world.outstandingApproved = outstandingApproved;
  world.tokenBalances = tokenBalances;
  world.vaultTokenBalance = await world.usdc.balanceOf(await world.vault.getAddress());
  world.vaultTotal = await world.vault.totalInsurerBalance();

  assertCoverage(world);
  assertDocuments(world);
  assertOutstanding(world);
  assertSolvency(world);
  assertFinalityAndPayments(world);
  assertPolicyTransitions(world);
}

async function execute(world: World, action: Action) {
  const actorIndex = "actor" in action ? action.actor : 0;
  const signer = world.accounts[actorIndex];
  switch (action.type) {
    case "issuePolicy": {
      const holder = world.customers[action.holder];
      const now = await time.latest();
      await (await world.pr.connect(signer).issuePolicy(
        holder.address,
        action.holder % 4,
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
      break;
    case "submitClaim": {
      const docs = IDENTITY_POOL.slice(action.docStart, action.docStart + action.docCount);
      await (await world.cr.connect(signer).submitClaim(action.policyId, action.amount, HASH(100 + action.policyId), docs)).wait();
      break;
    }
    case "assignVerifier": {
      const verifier = action.verifier === 0 || action.verifier > 6
        ? world.accounts[3 + (action.verifier % 7)]
        : world.accounts[action.verifier];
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
      const docs = IDENTITY_POOL.slice(action.docStart, action.docStart + action.docCount);
      await (await world.cr.connect(signer).respondToInfo(action.claimId, docs)).wait();
      break;
    }
    case "approveClaim":
      await (await world.cr.connect(signer).approveClaim(action.claimId, action.amount, action.useZeroReason ? ethers.ZeroHash : HASH(400 + action.claimId))).wait();
      break;
    case "rejectClaim":
      await (await world.cr.connect(signer).rejectClaim(action.claimId, action.useZeroReason ? ethers.ZeroHash : HASH(500 + action.claimId))).wait();
      break;
    case "depositFunds":
      await (await world.vault.connect(signer).depositFunds(action.amount)).wait();
      break;
    case "withdrawFunds":
      await (await world.vault.connect(signer).withdrawFunds(action.amount, world.accounts[action.to].address)).wait();
      break;
    case "settleClaim": {
      const before = new Set([...world.claims].filter(([id, c]) => c.status === ClaimStatus.Paid && id !== action.claimId).map(([id]) => id));
      await (await world.vault.connect(signer).settleClaim(action.claimId)).wait();
      const claim = await world.cr.getClaim(action.claimId);
      const previous = world.claims.get(action.claimId);
      if (previous && previous.status !== ClaimStatus.Paid && Number(claim.status) === ClaimStatus.Paid && !before.has(action.claimId)) {
        const current = world.claims.get(action.claimId);
        if (current) {
          current.paidTokens = claim.approvedAmount;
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

function assertInvariants(label: string, check: () => void) {
  try {
    check();
  } catch (error) {
    throw new Error(`${label}: ${(error as Error).message}`);
  }
}

const runs = Number(process.env.PROPERTY_RUNS ?? 50);
const actionsPerRun = 40;
const baseSeed = process.env.PROPERTY_SEED ? Number(process.env.PROPERTY_SEED) : undefined;

describe("ClaimChain invariant properties", function () {
  this.timeout(240_000);

  it(`maintains I1-I7 across random action sequences (${runs} runs x ${actionsPerRun} actions)`, async function () {
    const deployment = await deploy();
    let executedActions = 0;
    let failures = 0;

    for (let run = 0; run < runs; run++) {
      const seed = baseSeed === undefined ? Math.floor(Math.random() * 2 ** 31) : baseSeed + run;
      const snapshotId = await ethers.provider.send("evm_snapshot", []);
      try {
        const world: World = {
          ...deployment,
          policies: new Map(),
          claims: new Map(),
          oldStatuses: new Map(),
          oldPolicyStatuses: new Map(),
          documentOwners: new Map(),
          outstandingApproved: new Map(),
          tokenBalances: new Map(),
          withdrawnTo: new Map(),
          totalDeposited: 0n,
          totalWithdrawn: 0n,
          vaultTokenBalance: 0n,
          vaultTotal: 0n,
          snapshotId,
        };
        await refresh(world);
        const actions = fc.sample(fc.array(actionArb(), { minLength: actionsPerRun, maxLength: actionsPerRun }), { seed, numRuns: 1 })[0];
        for (let index = 0; index < actions.length; index++) {
          const action = actions[index];
          let succeeded = false;
          try {
            await execute(world, action);
            succeeded = true;
            executedActions++;
          } catch (error) {
            if (!isExpectedRevert(error)) {
              throw new Error(`unexpected error at run ${run} action ${index} (${action.type}): ${(error as Error).message}`);
            }
          }
          if (succeeded && action.type === "depositFunds") {
            world.totalDeposited += action.amount;
          }
          if (succeeded && action.type === "withdrawFunds") {
            const recipient = world.accounts[action.to].address;
            world.totalWithdrawn += action.amount;
            world.withdrawnTo.set(recipient, (world.withdrawnTo.get(recipient) ?? 0n) + action.amount);
          }
          await refresh(world);
        }
      } catch (error) {
        failures++;
        throw new Error(`invariant run ${run} failed with seed ${seed}: ${(error as Error).message}`);
      } finally {
        await ethers.provider.send("evm_revert", [snapshotId]);
      }
    }
    console.log(`property runs=${runs} actions=${executedActions} failures=${failures}`);
  });
});
