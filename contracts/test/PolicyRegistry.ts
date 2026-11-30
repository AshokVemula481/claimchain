import { expect } from "chai";
import hre from "hardhat";
import {
  loadFixture,
  time,
} from "@nomicfoundation/hardhat-network-helpers";
import type { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import type { PolicyRegistry, RoleManager } from "../typechain-types";

const { ethers } = hre;

const PolicyType = { Health: 0, Vehicle: 1, Life: 2, Property: 3 };
const PolicyStatus = { Active: 0, Pending: 1, Expired: 2, Lapsed: 3 };

interface IssueOverrides {
  holder?: string;
  policyType?: number;
  coverageAmount?: bigint;
  premium?: bigint;
  startDate?: number;
  endDate?: number;
  termsHash?: string;
}

describe("PolicyRegistry", function () {
  async function deployFixture() {
    const [admin, insurer, otherInsurer, holder, stranger, claimRegistry] =
      await ethers.getSigners();

    const roleManagerFactory = await ethers.getContractFactory("RoleManager");
    const roleManager = (await roleManagerFactory.deploy(
      admin.address,
    )) as RoleManager;
    await roleManager.waitForDeployment();
    const insurerRole = await roleManager.INSURER_ROLE();
    await (
      await roleManager.grantRole(insurerRole, insurer.address)
    ).wait();
    await (
      await roleManager.grantRole(insurerRole, otherInsurer.address)
    ).wait();

    const policyRegistryFactory = await ethers.getContractFactory(
      "PolicyRegistry",
    );
    const policyRegistry = (await policyRegistryFactory.deploy(
      await roleManager.getAddress(),
    )) as PolicyRegistry;
    await policyRegistry.waitForDeployment();

    return {
      policyRegistry,
      roleManager,
      admin,
      insurer,
      otherInsurer,
      holder,
      stranger,
      claimRegistry,
    };
  }

  async function issuePolicy(
    policyRegistry: PolicyRegistry,
    caller: SignerWithAddress,
    holderAddress: string,
    overrides: IssueOverrides = {},
  ): Promise<number> {
    const now = await time.latest();
    const sequence = Number(await policyRegistry.policyCount()) + 1;
    const args = {
      holder: overrides.holder ?? holderAddress,
      policyType: overrides.policyType ?? PolicyType.Health,
      coverageAmount: overrides.coverageAmount ?? 1_000n,
      premium: overrides.premium ?? 100n,
      startDate: overrides.startDate ?? now - 100,
      endDate: overrides.endDate ?? now + 3_600,
      termsHash: overrides.termsHash ?? ethers.id(`terms-${sequence}`),
    };

    await (
      await policyRegistry
        .connect(caller)
        .issuePolicy(
          args.holder,
          args.policyType,
          args.coverageAmount,
          args.premium,
          args.startDate,
          args.endDate,
          args.termsHash,
        )
    ).wait();

    return Number(await policyRegistry.policyCount());
  }

  it("deploys with the role manager, zero policy count and no claim registry", async function () {
    const { policyRegistry, roleManager } = await loadFixture(deployFixture);

    expect(await policyRegistry.roleManager()).to.equal(
      await roleManager.getAddress(),
    );
    expect(await policyRegistry.policyCount()).to.equal(0);
    expect(await policyRegistry.claimRegistry()).to.equal(ethers.ZeroAddress);
    expect(await policyRegistry.MAX_PAGE_SIZE()).to.equal(100);
  });

  it("reverts on a zero role manager address", async function () {
    const factory = await ethers.getContractFactory("PolicyRegistry");
    const ref = factory.attach(ethers.ZeroAddress) as PolicyRegistry;

    await expect(
      factory.deploy(ethers.ZeroAddress),
    ).to.be.revertedWithCustomError(ref, "ZeroRoleManager");
  });

  it("issues a policy with all stored fields and emits PolicyIssued", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    const now = await time.latest();
    const termsHash = ethers.id("terms-one");
    const startDate = now - 50;
    const endDate = now + 1_000;

    await expect(
      policyRegistry
        .connect(insurer)
        .issuePolicy(
          holder.address,
          PolicyType.Vehicle,
          5_000n,
          250n,
          startDate,
          endDate,
          termsHash,
        ),
    )
      .to.emit(policyRegistry, "PolicyIssued")
      .withArgs(
        1,
        holder.address,
        insurer.address,
        PolicyType.Vehicle,
        5_000n,
        termsHash,
      );

    const policy = await policyRegistry.getPolicy(1);
    expect(policy.id).to.equal(1);
    expect(policy.holder).to.equal(holder.address);
    expect(policy.policyType).to.equal(PolicyType.Vehicle);
    expect(policy.coverageAmount).to.equal(5_000n);
    expect(policy.coverageUsed).to.equal(0);
    expect(policy.premium).to.equal(250n);
    expect(policy.startDate).to.equal(startDate);
    expect(policy.endDate).to.equal(endDate);
    expect(policy.status).to.equal(PolicyStatus.Active);
    expect(policy.termsHash).to.equal(termsHash);
    expect(policy.issuer).to.equal(insurer.address);
    expect(policy.issuedAt).to.be.at.least(now);
    expect(await policyRegistry.policyCount()).to.equal(1);
    expect(await policyRegistry.policiesOfHolder(holder.address, 0, 10)).to.deep.equal(
      [1],
    );
  });

  it("assigns sequential ids starting at one", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);

    expect(await issuePolicy(policyRegistry, insurer, holder.address)).to.equal(
      1,
    );
    expect(await issuePolicy(policyRegistry, insurer, holder.address)).to.equal(
      2,
    );
    expect(await issuePolicy(policyRegistry, insurer, holder.address)).to.equal(
      3,
    );
    expect(await policyRegistry.policyCount()).to.equal(3);
  });

  it("reverts when a non-insurer tries to issue a policy", async function () {
    const { policyRegistry, admin, holder, stranger } = await loadFixture(
      deployFixture,
    );
    const now = await time.latest();
    const args: [string, number, bigint, bigint, number, number, string] = [
      holder.address,
      PolicyType.Health,
      1_000n,
      100n,
      now - 10,
      now + 1_000,
      ethers.id("terms"),
    ];

    await expect(
      policyRegistry.connect(stranger).issuePolicy(...args),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotInsurer");
    await expect(
      policyRegistry.connect(admin).issuePolicy(...args),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotInsurer");
  });

  it("enforces every issuePolicy validation with custom errors", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    const now = await time.latest();
    const termsHash = ethers.id("terms-valid");
    const validEnd = now + 1_000;

    await expect(
      policyRegistry
        .connect(insurer)
        .issuePolicy(
          ethers.ZeroAddress,
          PolicyType.Health,
          1_000n,
          100n,
          now - 10,
          validEnd,
          termsHash,
        ),
    ).to.be.revertedWithCustomError(policyRegistry, "ZeroHolder");

    await expect(
      policyRegistry
        .connect(insurer)
        .issuePolicy(
          holder.address,
          PolicyType.Health,
          0n,
          100n,
          now - 10,
          validEnd,
          termsHash,
        ),
    ).to.be.revertedWithCustomError(policyRegistry, "ZeroCoverageAmount");

    await expect(
      policyRegistry
        .connect(insurer)
        .issuePolicy(
          holder.address,
          PolicyType.Health,
          1_000n,
          100n,
          now + 100,
          now + 50,
          termsHash,
        ),
    ).to.be.revertedWithCustomError(policyRegistry, "InvalidPolicyPeriod");

    await expect(
      policyRegistry
        .connect(insurer)
        .issuePolicy(
          holder.address,
          PolicyType.Health,
          1_000n,
          100n,
          now - 100,
          now - 1,
          termsHash,
        ),
    ).to.be.revertedWithCustomError(policyRegistry, "PolicyAlreadyEnded");

    await expect(
      policyRegistry
        .connect(insurer)
        .issuePolicy(
          holder.address,
          PolicyType.Health,
          1_000n,
          100n,
          now - 10,
          validEnd,
          ethers.ZeroHash,
        ),
    ).to.be.revertedWithCustomError(policyRegistry, "ZeroTermsHash");
  });

  it("lets the issuer or an admin suspend, and rejects other callers", async function () {
    const {
      policyRegistry,
      insurer,
      otherInsurer,
      admin,
      holder,
      stranger,
    } = await loadFixture(deployFixture);
    const first = await issuePolicy(policyRegistry, insurer, holder.address);
    const second = await issuePolicy(policyRegistry, insurer, holder.address);
    const third = await issuePolicy(policyRegistry, insurer, holder.address);

    await expect(policyRegistry.connect(insurer).suspendPolicy(first))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(first, PolicyStatus.Active, PolicyStatus.Pending, insurer.address);
    await expect(policyRegistry.connect(admin).suspendPolicy(second))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(second, PolicyStatus.Active, PolicyStatus.Pending, admin.address);

    expect((await policyRegistry.getPolicy(first)).status).to.equal(
      PolicyStatus.Pending,
    );
    expect((await policyRegistry.getPolicy(second)).status).to.equal(
      PolicyStatus.Pending,
    );
    await expect(
      policyRegistry.connect(otherInsurer).suspendPolicy(third),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotIssuerOrAdmin");
    await expect(
      policyRegistry.connect(stranger).suspendPolicy(third),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotIssuerOrAdmin");
  });

  it("cannot suspend a policy that is not active", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    const id = await issuePolicy(policyRegistry, insurer, holder.address);

    await policyRegistry.connect(insurer).suspendPolicy(id);
    await expect(
      policyRegistry.connect(insurer).suspendPolicy(id),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Pending, PolicyStatus.Pending);
  });

  it("lets the issuer or an admin reactivate a pending policy before end date", async function () {
    const {
      policyRegistry,
      insurer,
      otherInsurer,
      admin,
      holder,
      stranger,
    } = await loadFixture(deployFixture);
    const first = await issuePolicy(policyRegistry, insurer, holder.address);
    const second = await issuePolicy(policyRegistry, insurer, holder.address);
    const third = await issuePolicy(policyRegistry, insurer, holder.address);

    await policyRegistry.connect(insurer).suspendPolicy(first);
    await expect(policyRegistry.connect(insurer).reactivatePolicy(first))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(first, PolicyStatus.Pending, PolicyStatus.Active, insurer.address);

    await policyRegistry.connect(insurer).suspendPolicy(second);
    await expect(policyRegistry.connect(admin).reactivatePolicy(second))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(second, PolicyStatus.Pending, PolicyStatus.Active, admin.address);

    await policyRegistry.connect(insurer).suspendPolicy(third);
    await expect(
      policyRegistry.connect(otherInsurer).reactivatePolicy(third),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotIssuerOrAdmin");
    await expect(
      policyRegistry.connect(stranger).reactivatePolicy(third),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotIssuerOrAdmin");
  });

  it("cannot reactivate an active policy or one past its end date", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    const activeId = await issuePolicy(policyRegistry, insurer, holder.address);
    const endedId = await issuePolicy(policyRegistry, insurer, holder.address);

    await expect(
      policyRegistry.connect(insurer).reactivatePolicy(activeId),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Active, PolicyStatus.Active);

    await policyRegistry.connect(insurer).suspendPolicy(endedId);
    const endedPolicy = await policyRegistry.getPolicy(endedId);
    await time.increaseTo(Number(endedPolicy.endDate));
    await expect(
      policyRegistry.connect(insurer).reactivatePolicy(endedId),
    )
      .to.be.revertedWithCustomError(policyRegistry, "PolicyEnded")
      .withArgs(endedId);
  });

  it("lets the issuer or an admin cancel active and pending policies", async function () {
    const {
      policyRegistry,
      insurer,
      otherInsurer,
      admin,
      holder,
      stranger,
    } = await loadFixture(deployFixture);
    const activeId = await issuePolicy(policyRegistry, insurer, holder.address);
    const pendingId = await issuePolicy(policyRegistry, insurer, holder.address);
    const protectedId = await issuePolicy(policyRegistry, insurer, holder.address);

    await expect(policyRegistry.connect(insurer).cancelPolicy(activeId))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(activeId, PolicyStatus.Active, PolicyStatus.Lapsed, insurer.address);

    await policyRegistry.connect(insurer).suspendPolicy(pendingId);
    await expect(policyRegistry.connect(admin).cancelPolicy(pendingId))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(pendingId, PolicyStatus.Pending, PolicyStatus.Lapsed, admin.address);

    await expect(
      policyRegistry.connect(otherInsurer).cancelPolicy(protectedId),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotIssuerOrAdmin");
    await expect(
      policyRegistry.connect(stranger).cancelPolicy(protectedId),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotIssuerOrAdmin");
  });

  it("treats lapsed policies as terminal", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    const id = await issuePolicy(policyRegistry, insurer, holder.address);
    await policyRegistry.connect(insurer).cancelPolicy(id);
    const policy = await policyRegistry.getPolicy(id);

    await expect(
      policyRegistry.connect(insurer).suspendPolicy(id),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Lapsed, PolicyStatus.Pending);
    await expect(
      policyRegistry.connect(insurer).reactivatePolicy(id),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Lapsed, PolicyStatus.Active);
    await expect(
      policyRegistry.connect(insurer).cancelPolicy(id),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Lapsed, PolicyStatus.Lapsed);

    await time.increaseTo(Number(policy.endDate) + 1);
    await expect(policyRegistry.connect(insurer).markExpired(id))
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Lapsed, PolicyStatus.Expired);
  });

  it("marks active and pending policies expired only after end date", async function () {
    const { policyRegistry, insurer, holder, stranger, admin } =
      await loadFixture(deployFixture);
    const activeId = await issuePolicy(policyRegistry, insurer, holder.address);
    const pendingId = await issuePolicy(policyRegistry, insurer, holder.address);
    await policyRegistry.connect(insurer).suspendPolicy(pendingId);
    const active = await policyRegistry.getPolicy(activeId);

    await time.setNextBlockTimestamp(Number(active.endDate));
    await expect(policyRegistry.connect(stranger).markExpired(activeId))
      .to.be.revertedWithCustomError(policyRegistry, "PolicyNotExpired")
      .withArgs(activeId);

    await time.increaseTo(Number(active.endDate) + 1);
    await expect(policyRegistry.connect(stranger).markExpired(activeId))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(activeId, PolicyStatus.Active, PolicyStatus.Expired, stranger.address);
    await expect(policyRegistry.connect(admin).markExpired(pendingId))
      .to.emit(policyRegistry, "PolicyStatusChanged")
      .withArgs(pendingId, PolicyStatus.Pending, PolicyStatus.Expired, admin.address);

    expect((await policyRegistry.getPolicy(activeId)).status).to.equal(
      PolicyStatus.Expired,
    );
    expect((await policyRegistry.getPolicy(pendingId)).status).to.equal(
      PolicyStatus.Expired,
    );
  });

  it("treats expired policies as terminal", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    const id = await issuePolicy(policyRegistry, insurer, holder.address);
    const policy = await policyRegistry.getPolicy(id);
    await time.increaseTo(Number(policy.endDate) + 1);
    await policyRegistry.connect(insurer).markExpired(id);

    await expect(
      policyRegistry.connect(insurer).suspendPolicy(id),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Expired, PolicyStatus.Pending);
    await expect(
      policyRegistry.connect(insurer).reactivatePolicy(id),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Expired, PolicyStatus.Active);
    await expect(
      policyRegistry.connect(insurer).cancelPolicy(id),
    )
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Expired, PolicyStatus.Lapsed);
    await expect(policyRegistry.connect(insurer).markExpired(id))
      .to.be.revertedWithCustomError(
        policyRegistry,
        "InvalidStatusTransition",
      )
      .withArgs(PolicyStatus.Expired, PolicyStatus.Expired);
  });

  it("reports isActive correctly before start, at boundaries, after end and by status", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    const now = await time.latest();
    const startDate = now + 100;
    const endDate = startDate + 1_000;
    const timedId = await issuePolicy(policyRegistry, insurer, holder.address, {
      startDate,
      endDate,
    });

    expect(await policyRegistry.isActive(timedId)).to.equal(false);
    await time.increaseTo(startDate);
    expect(await policyRegistry.isActive(timedId)).to.equal(true);
    await time.increaseTo(endDate);
    expect(await policyRegistry.isActive(timedId)).to.equal(true);
    await time.increaseTo(endDate + 1);
    expect(await policyRegistry.isActive(timedId)).to.equal(false);

    const pendingId = await issuePolicy(policyRegistry, insurer, holder.address);
    await policyRegistry.connect(insurer).suspendPolicy(pendingId);
    expect(await policyRegistry.isActive(pendingId)).to.equal(false);

    const lapsedId = await issuePolicy(policyRegistry, insurer, holder.address);
    await policyRegistry.connect(insurer).cancelPolicy(lapsedId);
    expect(await policyRegistry.isActive(lapsedId)).to.equal(false);

    const expiredId = await issuePolicy(policyRegistry, insurer, holder.address);
    const expired = await policyRegistry.getPolicy(expiredId);
    await time.increaseTo(Number(expired.endDate) + 1);
    await policyRegistry.connect(insurer).markExpired(expiredId);
    expect(await policyRegistry.isActive(expiredId)).to.equal(false);
  });

  it("lets only an admin set the claim registry and emits ClaimRegistrySet", async function () {
    const { policyRegistry, admin, holder, stranger, claimRegistry } =
      await loadFixture(deployFixture);

    await expect(
      policyRegistry.connect(stranger).setClaimRegistry(claimRegistry.address),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotAdmin");

    await expect(
      policyRegistry.connect(admin).setClaimRegistry(claimRegistry.address),
    )
      .to.emit(policyRegistry, "ClaimRegistrySet")
      .withArgs(ethers.ZeroAddress, claimRegistry.address);
    expect(await policyRegistry.claimRegistry()).to.equal(claimRegistry.address);

    await expect(
      policyRegistry.connect(admin).setClaimRegistry(holder.address),
    )
      .to.emit(policyRegistry, "ClaimRegistrySet")
      .withArgs(claimRegistry.address, holder.address);
  });

  it("lets only the claim registry consume coverage and emits CoverageConsumed", async function () {
    const {
      policyRegistry,
      insurer,
      admin,
      holder,
      stranger,
      claimRegistry,
    } = await loadFixture(deployFixture);
    const id = await issuePolicy(policyRegistry, insurer, holder.address);

    await expect(
      policyRegistry.connect(stranger).consumeCoverage(id, 200n, 0n),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotClaimRegistry");
    await expect(
      policyRegistry.connect(admin).consumeCoverage(id, 200n, 0n),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotClaimRegistry");
    await expect(
      policyRegistry.connect(insurer).consumeCoverage(id, 200n, 0n),
    ).to.be.revertedWithCustomError(policyRegistry, "CallerNotClaimRegistry");

    await policyRegistry
      .connect(admin)
      .setClaimRegistry(claimRegistry.address);
    const submittedAt = (await policyRegistry.getPolicy(id)).startDate;
    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(id, 200n, submittedAt),
    )
      .to.emit(policyRegistry, "CoverageConsumed")
      .withArgs(id, 200n, 800n);

    expect((await policyRegistry.getPolicy(id)).coverageUsed).to.equal(200n);
    expect(await policyRegistry.remainingCoverage(id)).to.equal(800n);
  });

  it("rejects coverage consumption above the remaining amount", async function () {
    const { policyRegistry, admin, insurer, holder, claimRegistry } =
      await loadFixture(deployFixture);
    const id = await issuePolicy(policyRegistry, insurer, holder.address);
    await policyRegistry.connect(admin).setClaimRegistry(claimRegistry.address);
    const submittedAt = (await policyRegistry.getPolicy(id)).startDate;
    await policyRegistry.connect(claimRegistry).consumeCoverage(id, 600n, submittedAt);

    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(id, 401n, submittedAt),
    )
      .to.be.revertedWithCustomError(policyRegistry, "CoverageExceeded")
      .withArgs(id, 401n, 400n);

    await policyRegistry.connect(claimRegistry).consumeCoverage(id, 400n, submittedAt);
    expect(await policyRegistry.remainingCoverage(id)).to.equal(0);
    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(id, 1n, submittedAt),
    )
      .to.be.revertedWithCustomError(policyRegistry, "CoverageExceeded")
      .withArgs(id, 1n, 0);
  });

  it("rejects coverage consumption on suspended/cancelled policies and invalid submission periods", async function () {
    const { policyRegistry, admin, insurer, holder, claimRegistry, stranger } =
      await loadFixture(deployFixture);
    await policyRegistry.connect(admin).setClaimRegistry(claimRegistry.address);

    const now = await time.latest();
    const pendingId = await issuePolicy(policyRegistry, insurer, holder.address);
    const lapsedId = await issuePolicy(policyRegistry, insurer, holder.address);
    const futureId = await issuePolicy(policyRegistry, insurer, holder.address, {
      startDate: now + 100,
      endDate: now + 200,
    });
    const expiredId = await issuePolicy(policyRegistry, insurer, holder.address);

    await policyRegistry.connect(insurer).suspendPolicy(pendingId);
    await policyRegistry.connect(insurer).cancelPolicy(lapsedId);

    const pendingSubmittedAt = (await policyRegistry.getPolicy(pendingId)).startDate;
    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(pendingId, 1n, pendingSubmittedAt),
    )
      .to.be.revertedWithCustomError(policyRegistry, "PolicyNotConsumable")
      .withArgs(pendingId, PolicyStatus.Pending);
    const lapsedSubmittedAt = (await policyRegistry.getPolicy(lapsedId)).startDate;
    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(lapsedId, 1n, lapsedSubmittedAt),
    )
      .to.be.revertedWithCustomError(policyRegistry, "PolicyNotConsumable")
      .withArgs(lapsedId, PolicyStatus.Lapsed);

    const future = await policyRegistry.getPolicy(futureId);
    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(
        futureId,
        1n,
        Number(future.startDate) - 1,
      ),
    )
      .to.be.revertedWithCustomError(policyRegistry, "ClaimSubmissionOutsidePolicyPeriod")
      .withArgs(futureId, Number(future.startDate) - 1);
    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(
        futureId,
        1n,
        Number(future.endDate) + 1,
      ),
    )
      .to.be.revertedWithCustomError(policyRegistry, "ClaimSubmissionOutsidePolicyPeriod")
      .withArgs(futureId, Number(future.endDate) + 1);

    const expired = await policyRegistry.getPolicy(expiredId);
    const submittedAt = Number(expired.startDate) + 1;
    await time.increaseTo(Number(expired.endDate) + 1);
    await policyRegistry.connect(stranger).markExpired(expiredId);
    await expect(
      policyRegistry.connect(claimRegistry).consumeCoverage(expiredId, 100n, submittedAt),
    )
      .to.emit(policyRegistry, "CoverageConsumed")
      .withArgs(expiredId, 100n, 900n);
  });

  it("consumeCoverage reverts for every PolicyStatus except Active and Expired", async function () {
    const { policyRegistry, admin, insurer, holder, claimRegistry } = await loadFixture(deployFixture);
    await policyRegistry.connect(admin).setClaimRegistry(claimRegistry.address);
    const statuses = ["Active", "Pending", "Expired", "Lapsed"] as const;
    for (const status of statuses) {
      const now = await time.latest();
      const id = await issuePolicy(policyRegistry, insurer, holder.address, { startDate: now - 10, endDate: now + 1000 });
      const policy = await policyRegistry.getPolicy(id);
      const inPeriod = Number(policy.startDate) + 1;
      if (status === "Pending") await policyRegistry.connect(insurer).suspendPolicy(id);
      else if (status === "Lapsed") await policyRegistry.connect(insurer).cancelPolicy(id);
      else if (status === "Expired") { await time.increaseTo(Number(policy.endDate) + 1); await policyRegistry.connect(admin).markExpired(id); }
      const call = policyRegistry.connect(claimRegistry).consumeCoverage(id, 1n, inPeriod);
      if (status === "Active" || status === "Expired") await expect(call).to.emit(policyRegistry, "CoverageConsumed");
      else await expect(call).to.be.revertedWithCustomError(policyRegistry, "PolicyNotConsumable");
    }
  });

  it("paginates holder policy ids with offset, limit and a hard cap", async function () {
    const { policyRegistry, insurer, holder, stranger } = await loadFixture(
      deployFixture,
    );

    for (let index = 0; index < 105; index++) {
      await issuePolicy(policyRegistry, insurer, holder.address);
    }

    expect(await policyRegistry.policyCount()).to.equal(105);
    expect(
      await policyRegistry.policiesOfHolder(holder.address, 0, 3),
    ).to.deep.equal([1, 2, 3]);
    expect(
      await policyRegistry.policiesOfHolder(holder.address, 100, 10),
    ).to.deep.equal([101, 102, 103, 104, 105]);
    expect(
      await policyRegistry.policiesOfHolder(holder.address, 0, 0),
    ).to.deep.equal([]);
    expect(
      await policyRegistry.policiesOfHolder(holder.address, 105, 10),
    ).to.deep.equal([]);
    expect(
      await policyRegistry.policiesOfHolder(stranger.address, 0, 10),
    ).to.deep.equal([]);

    const capped = await policyRegistry.policiesOfHolder(holder.address, 0, 1_000);
    expect(capped).to.have.length(100);
    expect(capped[0]).to.equal(1);
    expect(capped[99]).to.equal(100);
  });

  it("reverts when an unknown policy id is queried or changed", async function () {
    const { policyRegistry, insurer, holder } = await loadFixture(deployFixture);
    await issuePolicy(policyRegistry, insurer, holder.address);

    for (const id of [0, 2]) {
      await expect(policyRegistry.getPolicy(id))
        .to.be.revertedWithCustomError(policyRegistry, "PolicyNotFound")
        .withArgs(id);
      await expect(policyRegistry.remainingCoverage(id))
        .to.be.revertedWithCustomError(policyRegistry, "PolicyNotFound")
        .withArgs(id);
      await expect(policyRegistry.isActive(id))
        .to.be.revertedWithCustomError(policyRegistry, "PolicyNotFound")
        .withArgs(id);
    }
  });
});
