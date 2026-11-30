import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";

const ClaimStatus = { Submitted:0, UnderVerification:1, InfoRequested:2, Verified:3, Approved:4, Rejected:5, Paid:6 };

async function deployFixture() {
  const [admin, insurer, holder, verifier, stranger, otherInsurer] = await ethers.getSigners();
  const RoleManager = await ethers.getContractFactory("RoleManager");
  const rm = await RoleManager.deploy(admin.address);
  const INSURER = await rm.INSURER_ROLE();
  const VERIFIER = await rm.VERIFIER_ROLE();
  await rm.grantRole(INSURER, insurer.address);
  await rm.grantRole(INSURER, otherInsurer.address);
  await rm.grantRole(VERIFIER, verifier.address);

  const PolicyRegistry = await ethers.getContractFactory("PolicyRegistry");
  const pr = await PolicyRegistry.deploy(await rm.getAddress());
  const ClaimRegistry = await ethers.getContractFactory("ClaimRegistry");
  const cr = await ClaimRegistry.deploy(await rm.getAddress(), await pr.getAddress());
  await pr.connect(admin).setClaimRegistry(await cr.getAddress());
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const usdc = await MockUSDC.deploy(await rm.getAddress());
  const PayoutVault = await ethers.getContractFactory("PayoutVault");
  const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await usdc.getAddress());
  await cr.connect(admin).setPayoutVault(await vault.getAddress());

  const now = await time.latest();
  await pr.connect(insurer).issuePolicy(holder.address, 0, 1_000_000n, 1n, now - 100, now + 100000, ethers.id("terms"));
  await usdc.connect(admin).mint(insurer.address, 10_000_000n);
  await usdc.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
  return { admin, insurer, holder, verifier, stranger, otherInsurer, rm, pr, cr, usdc, vault, INSURER };
}

async function makeApproved(fx: any, amount=500_000n) {
  const tx = await fx.cr.connect(fx.holder).submitClaim(1, amount, ethers.id("inc"+amount.toString()), [ethers.id("doc"+amount.toString()+Math.random().toString())]);
  const r = await tx.wait();
  const id = await fx.cr.claimCount();
  await fx.cr.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
  await fx.cr.connect(fx.verifier).verifyClaim(id, ethers.id("rep"), 90);
  await fx.cr.connect(fx.insurer).approveClaim(id, amount, ethers.id("ok"));
  return id;
}

describe("PayoutVault", function () {
  it("constructor validates addresses", async function () {
    const fx = await loadFixture(deployFixture);
    const PayoutVault = await ethers.getContractFactory("PayoutVault");
    await expect(PayoutVault.deploy(ethers.ZeroAddress, fx.cr.target, fx.usdc.target)).to.be.revertedWithCustomError(PayoutVault, "ZeroRoleManager");
    await expect(PayoutVault.deploy(fx.rm.target, ethers.ZeroAddress, fx.usdc.target)).to.be.revertedWithCustomError(PayoutVault, "ZeroClaimRegistry");
    await expect(PayoutVault.deploy(fx.rm.target, fx.cr.target, ethers.ZeroAddress)).to.be.revertedWithCustomError(PayoutVault, "ZeroAsset");
  });

  it("pause/unpause admin only", async function () {
    const fx = await loadFixture(deployFixture);
    await expect(fx.vault.connect(fx.stranger).pause()).to.be.revertedWithCustomError(fx.vault, "CallerNotAdmin");
    await fx.vault.connect(fx.admin).pause();
    expect(await fx.vault.paused()).to.equal(true);
    await expect(fx.vault.connect(fx.stranger).unpause()).to.be.revertedWithCustomError(fx.vault, "CallerNotAdmin");
    await fx.vault.connect(fx.admin).unpause();
    expect(await fx.vault.paused()).to.equal(false);
  });

  it("depositFunds insurer only, nonzero, whenNotPaused, tracks balances", async function () {
    const fx = await loadFixture(deployFixture);
    await expect(fx.vault.connect(fx.stranger).depositFunds(1n)).to.be.revertedWithCustomError(fx.vault, "CallerNotInsurer");
    await expect(fx.vault.connect(fx.insurer).depositFunds(0n)).to.be.revertedWithCustomError(fx.vault, "ZeroAmount");
    await fx.vault.connect(fx.admin).pause();
    await expect(fx.vault.connect(fx.insurer).depositFunds(1n)).to.be.revertedWithCustomError(fx.vault, "EnforcedPause");
    await fx.vault.connect(fx.admin).unpause();
    await expect(fx.vault.connect(fx.insurer).depositFunds(1_000n))
      .to.emit(fx.vault, "FundsDeposited").withArgs(fx.insurer.address, 1_000n);
    expect(await fx.vault.insurerBalances(fx.insurer.address)).to.equal(1_000n);
    expect(await fx.vault.totalInsurerBalance()).to.equal(1_000n);
    expect(await fx.usdc.balanceOf(fx.vault.target)).to.equal(1_000n);
  });

  it("withdrawFunds respects free balance and reverts", async function () {
    const fx = await loadFixture(deployFixture);
    await fx.vault.connect(fx.insurer).depositFunds(1_000n);
    await expect(fx.vault.connect(fx.stranger).withdrawFunds(1n, fx.stranger.address)).to.be.revertedWithCustomError(fx.vault, "CallerNotInsurer");
    await expect(fx.vault.connect(fx.insurer).withdrawFunds(0n, fx.insurer.address)).to.be.revertedWithCustomError(fx.vault, "ZeroAmount");
    await expect(fx.vault.connect(fx.insurer).withdrawFunds(1n, ethers.ZeroAddress)).to.be.revertedWithCustomError(fx.vault, "ZeroRecipient");
    await expect(fx.vault.connect(fx.insurer).withdrawFunds(2_000n, fx.insurer.address)).to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");

    const id = await makeApproved(fx, 600n); // outstanding 600
    await expect(fx.vault.connect(fx.insurer).withdrawFunds(500n, fx.insurer.address)).to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");
    await expect(fx.vault.connect(fx.insurer).withdrawFunds(400n, fx.insurer.address))
      .to.emit(fx.vault, "FundsWithdrawn").withArgs(fx.insurer.address, fx.insurer.address, 400n);
    expect(await fx.vault.insurerBalances(fx.insurer.address)).to.equal(600n);
    expect(id).to.equal(1n);
  });

  it("settleClaim happy path, permissionless, CEI/events", async function () {
    const fx = await loadFixture(deployFixture);
    await fx.vault.connect(fx.insurer).depositFunds(1_000n);
    const id = await makeApproved(fx, 600n);
    expect(await fx.vault.canSettle(id)).to.equal(true);
    await expect(fx.vault.connect(fx.stranger).settleClaim(id))
      .to.emit(fx.vault, "ClaimSettled").withArgs(id, fx.insurer.address, fx.holder.address, 600n)
      .and.to.emit(fx.cr, "ClaimPaid").withArgs(id, 600n);
    expect(await fx.usdc.balanceOf(fx.holder.address)).to.equal(600n);
    expect(await fx.vault.insurerBalances(fx.insurer.address)).to.equal(400n);
    expect(await fx.vault.totalInsurerBalance()).to.equal(400n);
    expect(await fx.vault.settled(id)).to.equal(true);
    expect(await fx.cr.outstandingApproved(fx.insurer.address)).to.equal(0n);
    const claim = await fx.cr.getClaim(id);
    expect(claim.status).to.equal(ClaimStatus.Paid);
  });

  it("settleClaim reverts: not approved, already settled, paused, insufficient insurer/vault", async function () {
    const fx = await loadFixture(deployFixture);
    await fx.vault.connect(fx.insurer).depositFunds(1_000n);
    // submit not approved
    await fx.cr.connect(fx.holder).submitClaim(1, 100n, ethers.id("i"), [ethers.id("d1")]);
    await expect(fx.vault.settleClaim(1n)).to.be.revertedWithCustomError(fx.vault, "ClaimNotApproved");

    const id = await makeApproved(fx, 600n);
    await fx.vault.connect(fx.admin).pause();
    await expect(fx.vault.settleClaim(id)).to.be.revertedWithCustomError(fx.vault, "EnforcedPause");
    await fx.vault.connect(fx.admin).unpause();

    // insufficient insurer balance
    const id2 = await makeApproved(fx, 500n);
    await fx.vault.settleClaim(id); // balance becomes 400
    await expect(fx.vault.settleClaim(id2)).to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");
    await expect(fx.vault.settleClaim(id)).to.be.revertedWithCustomError(fx.vault, "ClaimNotSettled");
  });

  it("canSettle false cases", async function () {
    const fx = await loadFixture(deployFixture);
    expect(await fx.vault.canSettle(999n)).to.equal(false);
    await fx.cr.connect(fx.holder).submitClaim(1, 100n, ethers.id("i"), [ethers.id("d2")]);
    expect(await fx.vault.canSettle(1n)).to.equal(false);
    const id = await makeApproved(fx, 100n);
    expect(await fx.vault.canSettle(id)).to.equal(false); // no deposit
    await fx.vault.connect(fx.insurer).depositFunds(100n);
    expect(await fx.vault.canSettle(id)).to.equal(true);
  });
});
