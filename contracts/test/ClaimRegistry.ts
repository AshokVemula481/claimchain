import { expect } from "chai";
import hre from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";
import type { SignerWithAddress } from "@nomicfoundation/hardhat-ethers/signers";
import type { ClaimRegistry, PolicyRegistry, RoleManager } from "../typechain-types";

const { ethers } = hre;

const PolicyType = { Health: 0, Vehicle: 1, Life: 2, Property: 3 };
const ClaimStatus = {
  Submitted: 0,
  UnderVerification: 1,
  InfoRequested: 2,
  Verified: 3,
  Approved: 4,
  Rejected: 5,
  Paid: 6,
};

describe("ClaimRegistry", function () {
  async function deployFixture() {
    const [admin, insurer, verifier, verifier2, holder, otherHolder, stranger] =
      await ethers.getSigners();

    const RoleManager = await ethers.getContractFactory("RoleManager");
    const roleManager = (await RoleManager.deploy(admin.address)) as RoleManager;
    await roleManager.waitForDeployment();
    const INSURER_ROLE = await roleManager.INSURER_ROLE();
    const VERIFIER_ROLE = await roleManager.VERIFIER_ROLE();
    await (await roleManager.grantRole(INSURER_ROLE, insurer.address)).wait();
    await (await roleManager.grantRole(VERIFIER_ROLE, verifier.address)).wait();
    await (await roleManager.grantRole(VERIFIER_ROLE, verifier2.address)).wait();

    const PolicyRegistry = await ethers.getContractFactory("PolicyRegistry");
    const policyRegistry = (await PolicyRegistry.deploy(
      await roleManager.getAddress(),
    )) as PolicyRegistry;
    await policyRegistry.waitForDeployment();

    const ClaimRegistry = await ethers.getContractFactory("ClaimRegistry");
    const claimRegistry = (await ClaimRegistry.deploy(
      await roleManager.getAddress(),
      await policyRegistry.getAddress(),
    )) as ClaimRegistry;
    await claimRegistry.waitForDeployment();
    await (
      await policyRegistry.connect(admin).setClaimRegistry(await claimRegistry.getAddress())
    ).wait();

    const now = await time.latest();
    const policyArgs = [
      holder.address,
      PolicyType.Health,
      1_000n,
      100n,
      now - 100,
      now + 10_000,
      ethers.id("terms"),
    ] as const;
    await (
      await policyRegistry.connect(insurer).issuePolicy(...policyArgs)
    ).wait();
    const policyId = 1n;

    return {
      roleManager,
      policyRegistry,
      claimRegistry,
      admin,
      insurer,
      verifier,
      verifier2,
      holder,
      otherHolder,
      stranger,
      policyId,
      INSURER_ROLE,
      VERIFIER_ROLE,
    };
  }

  function doc(n: number) {
    return ethers.id(`doc-${n}`);
  }

  async function submit(
    claimRegistry: ClaimRegistry,
    holder: SignerWithAddress,
    policyId = 1n,
    amount = 200n,
    incident = ethers.id("incident"),
    docs = [doc(1)],
  ) {
    await claimRegistry.connect(holder).submitClaim(policyId, amount, incident, docs);
    return claimRegistry.claimCount();
  }

  async function submitAndAssign(fx: Awaited<ReturnType<typeof deployFixture>>) {
    const claimId = await submit(fx.claimRegistry, fx.holder);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(claimId, fx.verifier.address);
    return claimId;
  }

  it("deploys with dependencies and zero claim count", async function () {
    const { claimRegistry, roleManager, policyRegistry } = await loadFixture(deployFixture);
    expect(await claimRegistry.roleManager()).to.equal(await roleManager.getAddress());
    expect(await claimRegistry.policyRegistry()).to.equal(await policyRegistry.getAddress());
    expect(await claimRegistry.claimCount()).to.equal(0);
    expect(await claimRegistry.MAX_DOCUMENTS()).to.equal(10);
    expect(await claimRegistry.MAX_TOTAL_DOCUMENTS()).to.equal(20);
  });

  it("reverts on zero constructor addresses", async function () {
    const { roleManager, policyRegistry } = await loadFixture(deployFixture);
    const F = await ethers.getContractFactory("ClaimRegistry");
    await expect(F.deploy(ethers.ZeroAddress, await policyRegistry.getAddress()))
      .to.be.revertedWithCustomError(F, "ZeroRoleManager");
    await expect(F.deploy(await roleManager.getAddress(), ethers.ZeroAddress))
      .to.be.revertedWithCustomError(F, "ZeroPolicyRegistry");
  });

  it("submits a claim and stores all fields", async function () {
    const { claimRegistry, holder, policyId } = await loadFixture(deployFixture);
    const docs = [doc(1), doc(2)];
    const incident = ethers.id("incident-1");
    const before = await time.latest();

    await expect(claimRegistry.connect(holder).submitClaim(policyId, 300n, incident, docs))
      .to.emit(claimRegistry, "ClaimSubmitted")
      .withArgs(1n, policyId, holder.address, 300n, incident, docs);
    await expect(claimRegistry.connect(holder).submitClaim(policyId, 100n, ethers.id("i2"), [doc(3)]))
      .to.emit(claimRegistry, "ClaimStatusChanged"); // sanity: second submit emits

    const claim = await claimRegistry.getClaim(1n);
    expect(claim.id).to.equal(1n);
    expect(claim.policyId).to.equal(policyId);
    expect(claim.claimant).to.equal(holder.address);
    expect(claim.claimedAmount).to.equal(300n);
    expect(claim.approvedAmount).to.equal(0n);
    expect(claim.status).to.equal(ClaimStatus.Submitted);
    expect(claim.incidentHash).to.equal(incident);
    expect(claim.documentHashes).to.deep.equal(docs);
    expect(claim.assignedVerifier).to.equal(ethers.ZeroAddress);
    expect(claim.reportHash).to.equal(ethers.ZeroHash);
    expect(claim.confidence).to.equal(0);
    expect(claim.flagged).to.equal(false);
    expect(claim.submittedAt).to.be.at.least(before);
    expect(claim.updatedAt).to.equal(claim.submittedAt);
    expect(await claimRegistry.claimCount()).to.equal(2n);
    expect(await claimRegistry.documentOwner(doc(1))).to.equal(1n);
    expect(await claimRegistry.claimsOfClaimant(holder.address, 0, 10)).to.deep.equal([1n, 2n]);
  });

  it("prints submitClaim gas used", async function () {
    const { claimRegistry, holder, policyId } = await loadFixture(deployFixture);
    const tx = await claimRegistry.connect(holder).submitClaim(
      policyId, 200n, ethers.id("incident-gas"), [doc(10), doc(11)],
    );
    const receipt = await tx.wait();
    console.log(`submitClaim gas used: ${receipt!.gasUsed.toString()}`);
    expect(receipt!.gasUsed).to.be.gt(0n);
  });

  it("rejects invalid submissions", async function () {
    const fx = await loadFixture(deployFixture);
    const { claimRegistry, holder, otherHolder, policyId, policyRegistry, insurer, admin } = fx;
    const incident = ethers.id("incident");

    await expect(claimRegistry.connect(otherHolder).submitClaim(policyId, 1n, incident, [doc(1)]))
      .to.be.revertedWithCustomError(claimRegistry, "CallerNotHolder");

    await policyRegistry.connect(insurer).suspendPolicy(policyId);
    await expect(claimRegistry.connect(holder).submitClaim(policyId, 1n, incident, [doc(1)]))
      .to.be.revertedWithCustomError(claimRegistry, "PolicyInactive");
    await policyRegistry.connect(insurer).reactivatePolicy(policyId);

    await expect(claimRegistry.connect(holder).submitClaim(policyId, 0n, incident, [doc(1)]))
      .to.be.revertedWithCustomError(claimRegistry, "ZeroClaimedAmount");
    await expect(claimRegistry.connect(holder).submitClaim(policyId, 1001n, incident, [doc(1)]))
      .to.be.revertedWithCustomError(claimRegistry, "CoverageExceeded")
      .withArgs(policyId, 1001n, 1000n);

    await expect(claimRegistry.connect(holder).submitClaim(policyId, 1n, ethers.ZeroHash, [doc(1)]))
      .to.be.revertedWithCustomError(claimRegistry, "ZeroIncidentHash");
    await expect(claimRegistry.connect(holder).submitClaim(policyId, 1n, incident, []))
      .to.be.revertedWithCustomError(claimRegistry, "InvalidDocumentCount");
    const tooMany = Array.from({ length: 11 }, (_, i) => doc(100 + i));
    await expect(claimRegistry.connect(holder).submitClaim(policyId, 1n, incident, tooMany))
      .to.be.revertedWithCustomError(claimRegistry, "InvalidDocumentCount");

    await expect(claimRegistry.connect(holder).submitClaim(policyId, 1n, incident, [ethers.ZeroHash]))
      .to.be.revertedWithCustomError(claimRegistry, "ZeroDocumentHash");
    await expect(claimRegistry.connect(holder).submitClaim(policyId, 1n, incident, [doc(9), doc(9)]))
      .to.be.revertedWithCustomError(claimRegistry, "DuplicateDocumentInCall");

    // expired policy
    const now = await time.latest();
    await policyRegistry.connect(insurer).issuePolicy(holder.address, 0, 100n, 1n, now - 10, now + 20, ethers.id("t2"));
    const p2 = 2n;
    const c = await claimRegistry.connect(holder);
    await c.submitClaim(p2, 10n, incident, [doc(50)]);
    await time.increaseTo(now + 21);
    await expect(claimRegistry.connect(holder).submitClaim(p2, 10n, incident, [doc(51)]))
      .to.be.revertedWithCustomError(claimRegistry, "PolicyInactive");
    // admin role not needed, just avoid unused warning
    expect(await fx.roleManager.isAdmin(admin.address)).to.equal(true);
  });

  it("detects duplicate document hashes across live claims", async function () {
    const { claimRegistry, holder } = await loadFixture(deployFixture);
    await submit(claimRegistry, holder, 1n, 100n, ethers.id("i1"), [doc(1)]);
    await expect(submit(claimRegistry, holder, 1n, 100n, ethers.id("i2"), [doc(2), doc(1)]))
      .to.be.revertedWithCustomError(claimRegistry, "DuplicateDocument")
      .withArgs(doc(1), 1n);
  });

  it("assigns verifier by insurer/admin and validates rules", async function () {
    const fx = await loadFixture(deployFixture);
    const claimId = await submit(fx.claimRegistry, fx.holder);
    const claimId2 = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("i2"), [doc(2)]);
    const claimId3 = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("i3"), [doc(3)]);

    await expect(fx.claimRegistry.connect(fx.stranger).assignVerifier(claimId, fx.verifier.address))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotInsurerOrAdmin");
    await expect(fx.claimRegistry.connect(fx.insurer).assignVerifier(claimId, fx.stranger.address))
      .to.be.revertedWithCustomError(fx.claimRegistry, "VerifierRoleRequired");
    await fx.roleManager.grantRole(fx.VERIFIER_ROLE, fx.holder.address);
    await expect(fx.claimRegistry.connect(fx.insurer).assignVerifier(claimId, fx.holder.address))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ConflictOfInterest");

    await expect(fx.claimRegistry.connect(fx.insurer).assignVerifier(claimId, fx.verifier.address))
      .to.emit(fx.claimRegistry, "ClaimAssigned").withArgs(claimId, fx.verifier.address, fx.insurer.address)
      .and.to.emit(fx.claimRegistry, "ClaimStatusChanged")
      .withArgs(claimId, ClaimStatus.Submitted, ClaimStatus.UnderVerification, fx.insurer.address);
    expect((await fx.claimRegistry.getClaim(claimId)).status).to.equal(ClaimStatus.UnderVerification);
    expect((await fx.claimRegistry.getClaim(claimId)).assignedVerifier).to.equal(fx.verifier.address);

    await fx.claimRegistry.connect(fx.admin).assignVerifier(claimId2, fx.verifier2.address);
    expect((await fx.claimRegistry.getClaim(claimId2)).assignedVerifier).to.equal(fx.verifier2.address);

    await expect(fx.claimRegistry.connect(fx.insurer).assignVerifier(claimId, fx.verifier2.address))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");
    expect(claimId3).to.equal(3n);
  });

  it("allows verifier self-claim from queue", async function () {
    const fx = await loadFixture(deployFixture);
    const claimId = await submit(fx.claimRegistry, fx.holder);
    await expect(fx.claimRegistry.connect(fx.holder).claimForVerification(claimId))
      .to.be.revertedWithCustomError(fx.claimRegistry, "VerifierRoleRequired");
    await expect(fx.claimRegistry.connect(fx.verifier).claimForVerification(claimId))
      .to.emit(fx.claimRegistry, "ClaimAssigned")
      .withArgs(claimId, fx.verifier.address, fx.verifier.address);
    expect((await fx.claimRegistry.getClaim(claimId)).assignedVerifier).to.equal(fx.verifier.address);
    await expect(fx.claimRegistry.connect(fx.verifier2).claimForVerification(claimId))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");
  });

  it("only assigned verifier can verify or flag; validates confidence/report", async function () {
    const fx = await loadFixture(deployFixture);
    const claimId = await submitAndAssign(fx);
    const report = ethers.id("report");

    await expect(fx.claimRegistry.connect(fx.verifier2).verifyClaim(claimId, report, 90))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotAssignedVerifier");
    await expect(fx.claimRegistry.connect(fx.holder).verifyClaim(claimId, report, 90))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotVerifier");
    await expect(fx.claimRegistry.connect(fx.verifier).verifyClaim(claimId, ethers.ZeroHash, 90))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ZeroReportHash");
    await expect(fx.claimRegistry.connect(fx.verifier).verifyClaim(claimId, report, 101))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidConfidence");

    await expect(fx.claimRegistry.connect(fx.verifier).verifyClaim(claimId, report, 88))
      .to.emit(fx.claimRegistry, "EvidenceVerified")
      .withArgs(claimId, fx.verifier.address, report, 88)
      .and.to.emit(fx.claimRegistry, "ClaimStatusChanged")
      .withArgs(claimId, ClaimStatus.UnderVerification, ClaimStatus.Verified, fx.verifier.address);

    const claim = await fx.claimRegistry.getClaim(claimId);
    expect(claim.status).to.equal(ClaimStatus.Verified);
    expect(claim.reportHash).to.equal(report);
    expect(claim.confidence).to.equal(88);
    expect(claim.flagged).to.equal(false);
  });

  it("flags claim and records report/confidence", async function () {
    const fx = await loadFixture(deployFixture);
    const claimId = await submitAndAssign(fx);
    const report = ethers.id("flag-report");
    await expect(fx.claimRegistry.connect(fx.verifier).flagClaim(claimId, report, 42))
      .to.emit(fx.claimRegistry, "ClaimFlagged")
      .withArgs(claimId, fx.verifier.address, report, 42);
    const claim = await fx.claimRegistry.getClaim(claimId);
    expect(claim.flagged).to.equal(true);
    expect(claim.reportHash).to.equal(report);
    expect(claim.confidence).to.equal(42);
    expect(claim.status).to.equal(ClaimStatus.InfoRequested);
  });

  it("requestInfo allowed for verifier, issuing insurer, admin; rejected for others", async function () {
    const fx = await loadFixture(deployFixture);
    const c1 = await submitAndAssign(fx);
    const c2 = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("i2"), [doc(2)]);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(c2, fx.verifier.address);
    const c3 = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("i3"), [doc(3)]);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(c3, fx.verifier.address);
    const c4 = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("i4"), [doc(4)]);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(c4, fx.verifier.address);

    const note = ethers.id("note");
    await expect(fx.claimRegistry.connect(fx.stranger).requestInfo(c1, note))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotAuthorizedForInfoRequest");
    await expect(fx.claimRegistry.connect(fx.verifier).requestInfo(c1, ethers.ZeroHash))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ZeroNoteHash");

    await expect(fx.claimRegistry.connect(fx.verifier).requestInfo(c1, note))
      .to.emit(fx.claimRegistry, "InfoRequested").withArgs(c1, fx.verifier.address, note);
    await fx.claimRegistry.connect(fx.insurer).requestInfo(c2, note);
    await fx.claimRegistry.connect(fx.admin).requestInfo(c3, note);
    // issuing insurer can request on verified claim too
    await fx.claimRegistry.connect(fx.verifier).verifyClaim(c4, ethers.id("r"), 80);
    await fx.claimRegistry.connect(fx.insurer).requestInfo(c4, note);
    expect((await fx.claimRegistry.getClaim(c4)).status).to.equal(ClaimStatus.InfoRequested);
  });

  it("respondToInfo loop and document rules", async function () {
    const fx = await loadFixture(deployFixture);
    const claimId = await submitAndAssign(fx);
    await fx.claimRegistry.connect(fx.verifier).requestInfo(claimId, ethers.id("note"));

    await expect(fx.claimRegistry.connect(fx.stranger).respondToInfo(claimId, [doc(20)]))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotClaimant");
    await expect(fx.claimRegistry.connect(fx.holder).respondToInfo(claimId, []))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidDocumentCount");

    await expect(fx.claimRegistry.connect(fx.holder).respondToInfo(claimId, [doc(20), doc(21)]))
      .to.emit(fx.claimRegistry, "InfoProvided").withArgs(claimId, [doc(20), doc(21)])
      .and.to.emit(fx.claimRegistry, "ClaimStatusChanged")
      .withArgs(claimId, ClaimStatus.InfoRequested, ClaimStatus.UnderVerification, fx.holder.address);

    const claim = await fx.claimRegistry.getClaim(claimId);
    expect(claim.status).to.equal(ClaimStatus.UnderVerification);
    expect(claim.documentHashes.length).to.equal(3);
    expect(await fx.claimRegistry.documentOwner(doc(20))).to.equal(claimId);

    // can verify after info loop
    await fx.claimRegistry.connect(fx.verifier).verifyClaim(claimId, ethers.id("r2"), 70);
    expect((await fx.claimRegistry.getClaim(claimId)).status).to.equal(ClaimStatus.Verified);
  });

  it("enforces total document cap", async function () {
    const fx = await loadFixture(deployFixture);
    const initial = Array.from({ length: 10 }, (_, i) => doc(i + 1));
    await fx.claimRegistry.connect(fx.holder).submitClaim(1n, 100n, ethers.id("i"), initial);
    const claimId = 1n;
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(claimId, fx.verifier.address);
    await fx.claimRegistry.connect(fx.verifier).requestInfo(claimId, ethers.id("n"));
    const add10 = Array.from({ length: 10 }, (_, i) => doc(i + 11));
    await fx.claimRegistry.connect(fx.holder).respondToInfo(claimId, add10);
    await fx.claimRegistry.connect(fx.verifier).requestInfo(claimId, ethers.id("n2"));
    await expect(fx.claimRegistry.connect(fx.holder).respondToInfo(claimId, [doc(21)]))
      .to.be.revertedWithCustomError(fx.claimRegistry, "TotalDocumentsExceeded")
      .withArgs(21n, 20n);
  });

  it("rejects illegal status transitions table-driven", async function () {
    const fx = await loadFixture(deployFixture);
    // Submitted claim
    const submitted = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("s"), [doc(100)]);
    await expect(fx.claimRegistry.connect(fx.verifier).verifyClaim(submitted, ethers.id("r"), 1))
      .to.be.reverted; // not assigned/under verification
    await expect(fx.claimRegistry.connect(fx.holder).respondToInfo(submitted, [doc(101)]))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");

    // UnderVerification
    const uv = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("uv"), [doc(110)]);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(uv, fx.verifier.address);
    await expect(fx.claimRegistry.connect(fx.insurer).assignVerifier(uv, fx.verifier.address))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");
    await expect(fx.claimRegistry.connect(fx.holder).respondToInfo(uv, [doc(111)]))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");

    // Verified
    const verified = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("v"), [doc(120)]);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(verified, fx.verifier.address);
    await fx.claimRegistry.connect(fx.verifier).verifyClaim(verified, ethers.id("rv"), 90);
    await expect(fx.claimRegistry.connect(fx.verifier).verifyClaim(verified, ethers.id("rv2"), 90))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");
    await expect(fx.claimRegistry.connect(fx.verifier).flagClaim(verified, ethers.id("rf"), 90))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");

    // InfoRequested
    const info = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id("ir"), [doc(130)]);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(info, fx.verifier.address);
    await fx.claimRegistry.connect(fx.verifier).requestInfo(info, ethers.id("n"));
    await expect(fx.claimRegistry.connect(fx.verifier).verifyClaim(info, ethers.id("r"), 1))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");
    await expect(fx.claimRegistry.connect(fx.insurer).assignVerifier(info, fx.verifier.address))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition");

    // Submitted cannot be requested for info
    await expect(fx.claimRegistry.connect(fx.insurer).requestInfo(submitted, ethers.id("n")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "InvalidStatusTransition")
      .withArgs(ClaimStatus.Submitted, ClaimStatus.InfoRequested);
  });

  it("emits events with correct args", async function () {
    const fx = await loadFixture(deployFixture);
    const docs = [doc(200)];
    const incident = ethers.id("ev-inc");
    await expect(fx.claimRegistry.connect(fx.holder).submitClaim(1n, 100n, incident, docs))
      .to.emit(fx.claimRegistry, "ClaimSubmitted")
      .withArgs(1n, 1n, fx.holder.address, 100n, incident, docs)
      .and.to.emit(fx.claimRegistry, "ClaimStatusChanged")
      .withArgs(1n, ClaimStatus.Submitted, ClaimStatus.Submitted, fx.holder.address);

    await expect(fx.claimRegistry.connect(fx.insurer).assignVerifier(1n, fx.verifier.address))
      .to.emit(fx.claimRegistry, "ClaimAssigned").withArgs(1n, fx.verifier.address, fx.insurer.address)
      .and.to.emit(fx.claimRegistry, "ClaimStatusChanged")
      .withArgs(1n, ClaimStatus.Submitted, ClaimStatus.UnderVerification, fx.insurer.address);

    const report = ethers.id("rep");
    await expect(fx.claimRegistry.connect(fx.verifier).verifyClaim(1n, report, 77))
      .to.emit(fx.claimRegistry, "EvidenceVerified").withArgs(1n, fx.verifier.address, report, 77)
      .and.to.emit(fx.claimRegistry, "ClaimStatusChanged")
      .withArgs(1n, ClaimStatus.UnderVerification, ClaimStatus.Verified, fx.verifier.address);
  });

  it("paginates claimant claims and returns empty for out of range", async function () {
    const fx = await loadFixture(deployFixture);
    for (let i = 0; i < 5; i++) {
      await submit(fx.claimRegistry, fx.holder, 1n, 10n, ethers.id(`p-${i}`), [doc(300 + i)]);
    }
    expect(await fx.claimRegistry.claimsOfClaimant(fx.holder.address, 0, 2)).to.deep.equal([1n, 2n]);
    expect(await fx.claimRegistry.claimsOfClaimant(fx.holder.address, 3, 10)).to.deep.equal([4n, 5n]);
    expect(await fx.claimRegistry.claimsOfClaimant(fx.holder.address, 10, 10)).to.deep.equal([]);
    expect(await fx.claimRegistry.claimsOfClaimant(fx.holder.address, 0, 0)).to.deep.equal([]);
    expect(await fx.claimRegistry.claimsOfClaimant(fx.stranger.address, 0, 10)).to.deep.equal([]);
    const capped = await fx.claimRegistry.claimsOfClaimant(fx.holder.address, 0, 200);
    expect(capped).to.have.length(5);
  });

  it("reverts on unknown claim ids", async function () {
    const fx = await loadFixture(deployFixture);
    await expect(fx.claimRegistry.getClaim(0)).to.be.revertedWithCustomError(fx.claimRegistry, "ClaimNotFound");
    await expect(fx.claimRegistry.getClaim(1)).to.be.revertedWithCustomError(fx.claimRegistry, "ClaimNotFound");
    await expect(fx.claimRegistry.connect(fx.verifier).claimForVerification(99))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ClaimNotFound");
  });

  it("full lifecycle: submit->assign->verify->approve->markPaid", async function () {
    const fx = await loadFixture(deployFixture);
    await fx.claimRegistry.connect(fx.admin).setPayoutVault(fx.stranger.address);
    const claimId = await submit(fx.claimRegistry, fx.holder, 1n, 300n, ethers.id("life"), [doc(800)]);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(claimId, fx.verifier.address);
    await fx.claimRegistry.connect(fx.verifier).verifyClaim(claimId, ethers.id("r"), 90);
    await expect(fx.claimRegistry.connect(fx.insurer).approveClaim(claimId, 250n, ethers.id("ok")))
      .to.emit(fx.claimRegistry, "ClaimApproved")
      .withArgs(claimId, fx.insurer.address, 250n, ethers.id("ok"));
    expect(await fx.policyRegistry.remainingCoverage(1n)).to.equal(750n);
    await expect(fx.claimRegistry.connect(fx.stranger).markPaid(claimId))
      .to.emit(fx.claimRegistry, "ClaimPaid").withArgs(claimId, 250n);
    const claim = await fx.claimRegistry.getClaim(claimId);
    expect(claim.status).to.equal(ClaimStatus.Paid);
    expect(claim.approvedAmount).to.equal(250n);
  });

  it("approve/reject access, conflict, and payout vault rules", async function () {
    const fx = await loadFixture(deployFixture);
    const [,,, , , , , otherInsurer] = await ethers.getSigners();
    await fx.roleManager.grantRole(fx.INSURER_ROLE, otherInsurer.address);
    await fx.claimRegistry.connect(fx.admin).setPayoutVault(fx.verifier2.address);

    // insurer-as-claimant conflict
    const now = await time.latest();
    await fx.policyRegistry.connect(fx.insurer).issuePolicy(fx.insurer.address, 0, 500n, 1n, now-10, now+5000, ethers.id("self"));
    const selfPolicy = await fx.policyRegistry.policyCount();
    await fx.claimRegistry.connect(fx.insurer).submitClaim(selfPolicy, 100n, ethers.id("self-i"), [doc(770)]);
    const selfClaimId = await fx.claimRegistry.claimCount();
    await fx.claimRegistry.connect(fx.admin).assignVerifier(selfClaimId, fx.verifier.address);
    await fx.claimRegistry.connect(fx.verifier).verifyClaim(selfClaimId, ethers.id("r"), 80);
    await expect(fx.claimRegistry.connect(fx.insurer).approveClaim(selfClaimId, 50n, ethers.id("ok")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ConflictOfInterest");
    await expect(fx.claimRegistry.connect(fx.insurer).rejectClaim(selfClaimId, ethers.id("no")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ConflictOfInterest");

    const mkVerified = async (n: number) => {
      const id = await submit(fx.claimRegistry, fx.holder, 1n, 100n, ethers.id(`a${n}`), [doc(810+n)]);
      await fx.claimRegistry.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
      await fx.claimRegistry.connect(fx.verifier).verifyClaim(id, ethers.id("r"), 80);
      return id;
    };
    const c1 = await mkVerified(1);
    const c2 = await mkVerified(2);
    const c3 = await mkVerified(3);

    await expect(fx.claimRegistry.connect(otherInsurer).approveClaim(c1, 10n, ethers.id("x")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotAuthorizedForInfoRequest");
    await expect(fx.claimRegistry.connect(fx.holder).approveClaim(c1, 10n, ethers.id("x")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotAuthorizedForInfoRequest");
    await fx.claimRegistry.connect(fx.admin).approveClaim(c1, 10n, ethers.id("ok"));
    await fx.claimRegistry.connect(fx.verifier2).markPaid(c1);

    await expect(fx.claimRegistry.connect(otherInsurer).rejectClaim(c2, ethers.id("x")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotAuthorizedForInfoRequest");
    await fx.claimRegistry.connect(fx.insurer).rejectClaim(c2, ethers.id("rj"));

    await expect(fx.claimRegistry.connect(fx.stranger).setPayoutVault(fx.stranger.address))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotAdmin");
    await expect(fx.claimRegistry.connect(fx.admin).setPayoutVault(ethers.ZeroAddress))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ZeroPayoutVault");
    await expect(fx.claimRegistry.connect(fx.admin).setPayoutVault(fx.verifier.address))
      .to.emit(fx.claimRegistry, "PayoutVaultSet").withArgs(fx.verifier2.address, fx.verifier.address);
    await expect(fx.claimRegistry.connect(fx.stranger).markPaid(c3))
      .to.be.revertedWithCustomError(fx.claimRegistry, "CallerNotPayoutVault");
  });

  it("amount rules and reject releases documents; approved keeps locked", async function () {
    const fx = await loadFixture(deployFixture);
    await fx.claimRegistry.connect(fx.admin).setPayoutVault(fx.stranger.address);
    const mk = async (n: number, amt=100n) => {
      const id = await submit(fx.claimRegistry, fx.holder, 1n, amt, ethers.id(`m${n}`), [doc(830+n)]);
      await fx.claimRegistry.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
      await fx.claimRegistry.connect(fx.verifier).verifyClaim(id, ethers.id("r"), 80);
      return id;
    };
    const c1 = await mk(1, 100n);
    await expect(fx.claimRegistry.connect(fx.insurer).approveClaim(c1, 0n, ethers.id("r")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ZeroApprovedAmount");
    await expect(fx.claimRegistry.connect(fx.insurer).approveClaim(c1, 101n, ethers.id("r")))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ApprovedAmountExceedsClaim");
    await expect(fx.claimRegistry.connect(fx.insurer).approveClaim(c1, 100n, ethers.ZeroHash))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ZeroReasonHash");
    await expect(fx.claimRegistry.connect(fx.insurer).rejectClaim(c1, ethers.ZeroHash))
      .to.be.revertedWithCustomError(fx.claimRegistry, "ZeroReasonHash");

    // two claims exceed coverage: policy 1000, first 700 ok, second 400 reverts
    const b1 = await mk(2, 700n);
    const b2 = await mk(3, 400n);
    await fx.claimRegistry.connect(fx.insurer).approveClaim(b1, 700n, ethers.id("ok"));
    expect(await fx.claimRegistry.outstandingApproved(fx.insurer.address)).to.equal(700n);
    await expect(fx.claimRegistry.connect(fx.insurer).approveClaim(b2, 400n, ethers.id("ok")))
      .to.be.revertedWithCustomError(fx.policyRegistry, "CoverageExceeded");
    expect(await fx.claimRegistry.outstandingApproved(fx.insurer.address)).to.equal(700n);

    const rej = await mk(4, 50n);
    const rejHash = doc(834);
    await expect(fx.claimRegistry.connect(fx.insurer).rejectClaim(rej, ethers.id("bad")))
      .to.emit(fx.claimRegistry, "ClaimRejected");
    expect(await fx.claimRegistry.documentOwner(rejHash)).to.equal(0n);
    await submit(fx.claimRegistry, fx.holder, 1n, 10n, ethers.id("resubmit"), [rejHash]); // accepted

    // approved/paid locked
    await expect(submit(fx.claimRegistry, fx.holder, 1n, 10n, ethers.id("dup-paid"), [doc(831)]))
      .to.be.revertedWithCustomError(fx.claimRegistry, "DuplicateDocument");
  });

  it("complete state machine table-driven", async function () {
    const fx = await loadFixture(deployFixture);
    await fx.claimRegistry.connect(fx.admin).setPayoutVault(fx.stranger.address);
    const reason = ethers.id("reason");
    const report = ethers.id("report");

    const mk = async (target: number, n: number) => {
      const id = await submit(fx.claimRegistry, fx.holder, 1n, 50n, ethers.id(`sm-${target}-${n}`), [doc(9000+target*20+n)]);
      if (target === ClaimStatus.Submitted) return id;
      await fx.claimRegistry.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
      if (target === ClaimStatus.UnderVerification) return id;
      if (target === ClaimStatus.InfoRequested) { await fx.claimRegistry.connect(fx.verifier).requestInfo(id, reason); return id; }
      await fx.claimRegistry.connect(fx.verifier).verifyClaim(id, report, 80);
      if (target === ClaimStatus.Verified) return id;
      if (target === ClaimStatus.Approved) { await fx.claimRegistry.connect(fx.insurer).approveClaim(id, 10n, reason); return id; }
      if (target === ClaimStatus.Rejected) { await fx.claimRegistry.connect(fx.insurer).rejectClaim(id, reason); return id; }
      if (target === ClaimStatus.Paid) { await fx.claimRegistry.connect(fx.insurer).approveClaim(id, 10n, reason); await fx.claimRegistry.connect(fx.stranger).markPaid(id); return id; }
      throw new Error("bad target");
    };

    const states = [0,1,2,3,4,5,6];
    let n = 0;
    for (const status of states) {
      const actions: Array<[string, () => Promise<any>, number[]]> = [
        ["assign", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.insurer).assignVerifier(id, fx.verifier2.address); }, [ClaimStatus.Submitted]],
        ["selfClaim", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.verifier2).claimForVerification(id); }, [ClaimStatus.Submitted]],
        ["verify", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.verifier).verifyClaim(id, report, 70); }, [ClaimStatus.UnderVerification]],
        ["flag", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.verifier).flagClaim(id, report, 70); }, [ClaimStatus.UnderVerification]],
        ["requestInfo", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.insurer).requestInfo(id, reason); }, [ClaimStatus.UnderVerification, ClaimStatus.Verified]],
        ["respond", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.holder).respondToInfo(id, [doc(9900+status*20+n)]); }, [ClaimStatus.InfoRequested]],
        ["approve", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.insurer).approveClaim(id, 10n, reason); }, [ClaimStatus.Verified]],
        ["reject", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.insurer).rejectClaim(id, reason); }, [ClaimStatus.Verified]],
        ["markPaid", async () => { const id=await mk(status,n++); return fx.claimRegistry.connect(fx.stranger).markPaid(id); }, [ClaimStatus.Approved]],
      ];
      for (const [, run, allowed] of actions) {
        const p = run();
        if (allowed.includes(status)) await p;
        else await expect(p).to.be.reverted;
      }
    }
  });

  it("getPayoutInfo and new events/args", async function () {
    const fx = await loadFixture(deployFixture);
    await expect(fx.claimRegistry.connect(fx.admin).setPayoutVault(fx.stranger.address))
      .to.emit(fx.claimRegistry, "PayoutVaultSet").withArgs(ethers.ZeroAddress, fx.stranger.address);
    const id = await submit(fx.claimRegistry, fx.holder);
    await fx.claimRegistry.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
    await fx.claimRegistry.connect(fx.verifier).verifyClaim(id, ethers.id("r"), 80);
    await expect(fx.claimRegistry.connect(fx.insurer).approveClaim(id, 123n, ethers.id("reason")))
      .to.emit(fx.claimRegistry, "ClaimApproved").withArgs(id, fx.insurer.address, 123n, ethers.id("reason"))
      .and.to.emit(fx.claimRegistry, "ClaimStatusChanged").withArgs(id, ClaimStatus.Verified, ClaimStatus.Approved, fx.insurer.address);
    const [claimant, issuer, approvedAmount, status] = await fx.claimRegistry.getPayoutInfo(id);
    expect(claimant).to.equal(fx.holder.address);
    expect(issuer).to.equal(fx.insurer.address);
    expect(approvedAmount).to.equal(123n);
    expect(status).to.equal(ClaimStatus.Approved);
    expect(await fx.claimRegistry.outstandingApproved(fx.insurer.address)).to.equal(123n);
    await fx.claimRegistry.connect(fx.stranger).markPaid(id);
    expect(await fx.claimRegistry.outstandingApproved(fx.insurer.address)).to.equal(0n);
  });
});
