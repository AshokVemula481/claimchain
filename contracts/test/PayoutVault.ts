import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";

const ClaimStatus = { Submitted: 0, UnderVerification: 1, InfoRequested: 2, Verified: 3, Approved: 4, Rejected: 5, Paid: 6 };

async function fullFixture() {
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

async function makeApproved(fx: any, amount = 500_000n, salt = "") {
  const s = salt || `${amount}-${Math.random()}`;
  await fx.cr.connect(fx.holder).submitClaim(1, amount, ethers.id("inc" + s), [ethers.id("doc" + s)]);
  const id = await fx.cr.claimCount();
  await fx.cr.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
  await fx.cr.connect(fx.verifier).verifyClaim(id, ethers.id("rep" + s), 90);
  await fx.cr.connect(fx.insurer).approveClaim(id, amount, ethers.id("ok" + s));
  return id;
}

describe("PayoutVault", function () {
  describe("constructor", function () {
    it("reverts on zero role manager, claim registry, or asset", async function () {
      const fx = await loadFixture(fullFixture);
      const PayoutVault = await ethers.getContractFactory("PayoutVault");
      await expect(PayoutVault.deploy(ethers.ZeroAddress, fx.cr.target, fx.usdc.target)).to.be.revertedWithCustomError(PayoutVault, "ZeroRoleManager");
      await expect(PayoutVault.deploy(fx.rm.target, ethers.ZeroAddress, fx.usdc.target)).to.be.revertedWithCustomError(PayoutVault, "ZeroClaimRegistry");
      await expect(PayoutVault.deploy(fx.rm.target, fx.cr.target, ethers.ZeroAddress)).to.be.revertedWithCustomError(PayoutVault, "ZeroAsset");
    });
  });

  describe("pause/unpause", function () {
    it("allows only admin and toggles paused state", async function () {
      const fx = await loadFixture(fullFixture);
      await expect(fx.vault.connect(fx.stranger).pause()).to.be.revertedWithCustomError(fx.vault, "CallerNotAdmin");
      await fx.vault.connect(fx.admin).pause();
      expect(await fx.vault.paused()).to.equal(true);
      await expect(fx.vault.connect(fx.stranger).unpause()).to.be.revertedWithCustomError(fx.vault, "CallerNotAdmin");
      await fx.vault.connect(fx.admin).unpause();
      expect(await fx.vault.paused()).to.equal(false);
    });
  });

  describe("depositFunds", function () {
    it("tracks insurer balance, emits event, and enforces guards", async function () {
      const fx = await loadFixture(fullFixture);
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

    it("reverts UnsupportedToken for fee-on-transfer assets", async function () {
      const [admin, insurer] = await ethers.getSigners();
      const RoleManager = await ethers.getContractFactory("RoleManager");
      const rm = await RoleManager.deploy(admin.address);
      await rm.grantRole(await rm.INSURER_ROLE(), insurer.address);
      const MockCR = await ethers.getContractFactory("MockClaimRegistryForVault");
      const cr = await MockCR.deploy();
      const Fee = await ethers.getContractFactory("MockFeeOnTransferERC20");
      const token = await Fee.deploy(100);
      const PayoutVault = await ethers.getContractFactory("PayoutVault");
      const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await token.getAddress());
      await token.mint(insurer.address, 1_000_000n);
      await token.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
      await expect(vault.connect(insurer).depositFunds(1_000_000n)).to.be.revertedWithCustomError(vault, "UnsupportedToken");
    });

    it("blocks reentrancy via ERC20 transferFrom hook", async function () {
      const [admin, insurer] = await ethers.getSigners();
      const RoleManager = await ethers.getContractFactory("RoleManager");
      const rm = await RoleManager.deploy(admin.address);
      await rm.grantRole(await rm.INSURER_ROLE(), insurer.address);
      const MockCR = await ethers.getContractFactory("MockClaimRegistryForVault");
      const cr = await MockCR.deploy();
      const Re = await ethers.getContractFactory("ReenterDepositERC20");
      const token = await Re.deploy();
      const PayoutVault = await ethers.getContractFactory("PayoutVault");
      const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await token.getAddress());
      await token.mint(insurer.address, 1_000n);
      await token.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
      await token.setVault(await vault.getAddress());
      await expect(vault.connect(insurer).depositFunds(100n)).to.be.revertedWithCustomError(vault, "ReentrancyGuardReentrantCall");
    });
  });

  describe("withdrawFunds", function () {
    it("withdraws only free balance and enforces guards", async function () {
      const fx = await loadFixture(fullFixture);
      await fx.vault.connect(fx.insurer).depositFunds(1_000n);
      await expect(fx.vault.connect(fx.stranger).withdrawFunds(1n, fx.stranger.address)).to.be.revertedWithCustomError(fx.vault, "CallerNotInsurer");
      await expect(fx.vault.connect(fx.insurer).withdrawFunds(0n, fx.insurer.address)).to.be.revertedWithCustomError(fx.vault, "ZeroAmount");
      await expect(fx.vault.connect(fx.insurer).withdrawFunds(1n, ethers.ZeroAddress)).to.be.revertedWithCustomError(fx.vault, "ZeroRecipient");
      await expect(fx.vault.connect(fx.insurer).withdrawFunds(2_000n, fx.insurer.address)).to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");
      const id = await makeApproved(fx, 600n, "w1");
      await expect(fx.vault.connect(fx.insurer).withdrawFunds(500n, fx.insurer.address)).to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");
      await expect(fx.vault.connect(fx.insurer).withdrawFunds(400n, fx.insurer.address))
        .to.emit(fx.vault, "FundsWithdrawn").withArgs(fx.insurer.address, fx.insurer.address, 400n);
      expect(await fx.vault.insurerBalances(fx.insurer.address)).to.equal(600n);
      expect(id).to.equal(1n);
    });

    it("allows full withdrawal when no outstanding and reverts when outstanding consumes balance", async function () {
      const fx = await loadFixture(fullFixture);
      await fx.vault.connect(fx.insurer).depositFunds(500n);
      await fx.vault.connect(fx.insurer).withdrawFunds(500n, fx.insurer.address);
      expect(await fx.vault.insurerBalances(fx.insurer.address)).to.equal(0n);
      await fx.vault.connect(fx.insurer).depositFunds(100n);
      await makeApproved(fx, 100n, "fb");
      await expect(fx.vault.connect(fx.insurer).withdrawFunds(1n, fx.insurer.address)).to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");
    });

    it("blocks reentrancy via ERC20 transfer hook", async function () {
      const [admin, insurer] = await ethers.getSigners();
      const RoleManager = await ethers.getContractFactory("RoleManager");
      const rm = await RoleManager.deploy(admin.address);
      await rm.grantRole(await rm.INSURER_ROLE(), insurer.address);
      const MockCR = await ethers.getContractFactory("MockClaimRegistryForVault");
      const cr = await MockCR.deploy();
      const Re = await ethers.getContractFactory("ReenterWithdrawERC20");
      const token = await Re.deploy();
      const PayoutVault = await ethers.getContractFactory("PayoutVault");
      const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await token.getAddress());
      await token.mint(insurer.address, 1000n);
      await token.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
      await vault.connect(insurer).depositFunds(100n);
      await token.setVault(await vault.getAddress());
      await token.setWithdrawTo(insurer.address);
      await expect(vault.connect(insurer).withdrawFunds(50n, insurer.address)).to.be.revertedWithCustomError(vault, "ReentrancyGuardReentrantCall");
    });
  });

  describe("canSettle", function () {
    it("returns false for missing, unapproved, unfunded, illiquid, or settled claims", async function () {
      const fx = await loadFixture(fullFixture);
      expect(await fx.vault.canSettle(999n)).to.equal(false);
      await fx.cr.connect(fx.holder).submitClaim(1, 100n, ethers.id("i"), [ethers.id("d2")]);
      expect(await fx.vault.canSettle(1n)).to.equal(false);
      const id = await makeApproved(fx, 100n, "cs1");
      expect(await fx.vault.canSettle(id)).to.equal(false);
      await fx.vault.connect(fx.insurer).depositFunds(100n);
      expect(await fx.vault.canSettle(id)).to.equal(true);
      await ethers.provider.send("hardhat_impersonateAccount", [fx.vault.target as string]);
      await ethers.provider.send("hardhat_setBalance", [fx.vault.target as string, "0x1000000000000000000"]);
      const vaultSigner = await ethers.getSigner(fx.vault.target as string);
      await fx.usdc.connect(vaultSigner).transfer(fx.stranger.address, 100n);
      await ethers.provider.send("hardhat_stopImpersonatingAccount", [fx.vault.target as string]);
      expect(await fx.vault.canSettle(id)).to.equal(false);
      await fx.usdc.connect(fx.stranger).transfer(fx.vault.target, 100n);
      await fx.vault.connect(fx.stranger).settleClaim(id);
      expect(await fx.vault.canSettle(id)).to.equal(false);
    });

    it("returns false for zero claimant/insurer/amount or non-approved payout status", async function () {
      const [admin, insurer, holder] = await ethers.getSigners();
      const RoleManager = await ethers.getContractFactory("RoleManager");
      const rm = await RoleManager.deploy(admin.address);
      await rm.grantRole(await rm.INSURER_ROLE(), insurer.address);
      const MockCR = await ethers.getContractFactory("MockClaimRegistryForVault");
      const cr = await MockCR.deploy();
      const MockUSDC = await ethers.getContractFactory("MockUSDC");
      const usdc = await MockUSDC.deploy(await rm.getAddress());
      const PayoutVault = await ethers.getContractFactory("PayoutVault");
      const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await usdc.getAddress());
      await cr.setPayout(1, ethers.ZeroAddress, insurer.address, 100n, ClaimStatus.Approved);
      await cr.setPayout(2, holder.address, ethers.ZeroAddress, 100n, ClaimStatus.Approved);
      await cr.setPayout(3, holder.address, insurer.address, 0n, ClaimStatus.Approved);
      await cr.setPayout(4, holder.address, insurer.address, 100n, ClaimStatus.Paid);
      expect(await vault.canSettle(1)).to.equal(false);
      expect(await vault.canSettle(2)).to.equal(false);
      expect(await vault.canSettle(3)).to.equal(false);
      expect(await vault.canSettle(4)).to.equal(false);
    });
  });

  describe("settleClaim", function () {
    it("settles approved claim permissionlessly with CEI and events", async function () {
      const fx = await loadFixture(fullFixture);
      await fx.vault.connect(fx.insurer).depositFunds(1_000n);
      const id = await makeApproved(fx, 600n, "s1");
      expect(await fx.vault.canSettle(id)).to.equal(true);
      await expect(fx.vault.connect(fx.stranger).settleClaim(id))
        .to.emit(fx.vault, "ClaimSettled").withArgs(id, fx.insurer.address, fx.holder.address, 600n)
        .and.to.emit(fx.cr, "ClaimPaid").withArgs(id, 600n);
      expect(await fx.usdc.balanceOf(fx.holder.address)).to.equal(600n);
      expect(await fx.vault.insurerBalances(fx.insurer.address)).to.equal(400n);
      expect(await fx.vault.totalInsurerBalance()).to.equal(400n);
      expect(await fx.vault.settled(id)).to.equal(true);
      expect(await fx.cr.outstandingApproved(fx.insurer.address)).to.equal(0n);
      expect((await fx.cr.getClaim(id)).status).to.equal(ClaimStatus.Paid);
    });

    it("reverts for not approved, paused, insufficient insurer balance, and already settled", async function () {
      const fx = await loadFixture(fullFixture);
      await fx.vault.connect(fx.insurer).depositFunds(1_000n);
      await fx.cr.connect(fx.holder).submitClaim(1, 100n, ethers.id("i"), [ethers.id("d1")]);
      await expect(fx.vault.settleClaim(1n)).to.be.revertedWithCustomError(fx.vault, "ClaimNotApproved");
      const id = await makeApproved(fx, 600n, "s2");
      await fx.vault.connect(fx.admin).pause();
      await expect(fx.vault.settleClaim(id)).to.be.revertedWithCustomError(fx.vault, "EnforcedPause");
      await fx.vault.connect(fx.admin).unpause();
      const id2 = await makeApproved(fx, 500n, "s3");
      await fx.vault.settleClaim(id);
      await expect(fx.vault.settleClaim(id2)).to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");
      await expect(fx.vault.settleClaim(id)).to.be.revertedWithCustomError(fx.vault, "ClaimNotSettled");
    });

    it("reverts when vault token liquidity is lower than insurer accounting", async function () {
      const [admin, insurer, holder, verifier, stranger] = await ethers.getSigners();
      const RoleManager = await ethers.getContractFactory("RoleManager");
      const rm = await RoleManager.deploy(admin.address);
      await rm.grantRole(await rm.INSURER_ROLE(), insurer.address);
      await rm.grantRole(await rm.VERIFIER_ROLE(), verifier.address);
      const PolicyRegistry = await ethers.getContractFactory("PolicyRegistry");
      const pr = await PolicyRegistry.deploy(await rm.getAddress());
      const ClaimRegistry = await ethers.getContractFactory("ClaimRegistry");
      const cr = await ClaimRegistry.deploy(await rm.getAddress(), await pr.getAddress());
      await pr.connect(admin).setClaimRegistry(await cr.getAddress());
      const Mock = await ethers.getContractFactory("MockERC20FailTransfer");
      const token = await Mock.deploy();
      const PayoutVault = await ethers.getContractFactory("PayoutVault");
      const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await token.getAddress());
      await cr.connect(admin).setPayoutVault(await vault.getAddress());
      const now = await time.latest();
      await pr.connect(insurer).issuePolicy(holder.address, 0, 1_000_000n, 1n, now - 100, now + 100000, ethers.id("terms"));
      await token.transfer(insurer.address, 1_000n);
      await token.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
      await vault.connect(insurer).depositFunds(1_000n);
      await cr.connect(holder).submitClaim(1, 600n, ethers.id("inc-liq"), [ethers.id("doc-liq")]);
      const id = await cr.claimCount();
      await cr.connect(insurer).assignVerifier(id, verifier.address);
      await cr.connect(verifier).verifyClaim(id, ethers.id("rep-liq"), 90);
      await cr.connect(insurer).approveClaim(id, 600n, ethers.id("ok-liq"));
      await ethers.provider.send("hardhat_impersonateAccount", [await vault.getAddress()]);
      await ethers.provider.send("hardhat_setBalance", [await vault.getAddress(), "0x1000000000000000000"]);
      const vaultSigner = await ethers.getSigner(await vault.getAddress());
      await token.connect(vaultSigner).transfer(stranger.address, 500n);
      await ethers.provider.send("hardhat_stopImpersonatingAccount", [await vault.getAddress()]);
      await expect(vault.settleClaim(id)).to.be.revertedWithCustomError(vault, "InsufficientVaultLiquidity");
    });

    it("blocks reentrancy via ERC20 transfer hook", async function () {
      const [admin, insurer, holder, verifier] = await ethers.getSigners();
      const RoleManager = await ethers.getContractFactory("RoleManager");
      const rm = await RoleManager.deploy(admin.address);
      await rm.grantRole(await rm.INSURER_ROLE(), insurer.address);
      await rm.grantRole(await rm.VERIFIER_ROLE(), verifier.address);
      const PolicyRegistry = await ethers.getContractFactory("PolicyRegistry");
      const pr = await PolicyRegistry.deploy(await rm.getAddress());
      const ClaimRegistry = await ethers.getContractFactory("ClaimRegistry");
      const cr = await ClaimRegistry.deploy(await rm.getAddress(), await pr.getAddress());
      await pr.connect(admin).setClaimRegistry(await cr.getAddress());
      const Re = await ethers.getContractFactory("ReenterSettleERC20");
      const token = await Re.deploy();
      const PayoutVault = await ethers.getContractFactory("PayoutVault");
      const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await token.getAddress());
      await cr.connect(admin).setPayoutVault(await vault.getAddress());
      const now = await time.latest();
      await pr.connect(insurer).issuePolicy(holder.address, 0, 1_000_000n, 1n, now - 100, now + 100000, ethers.id("terms"));
      await token.mint(insurer.address, 1_000n);
      await token.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
      await vault.connect(insurer).depositFunds(1_000n);
      await cr.connect(holder).submitClaim(1, 100n, ethers.id("i-r"), [ethers.id("d-r")]);
      const id = await cr.claimCount();
      await cr.connect(insurer).assignVerifier(id, verifier.address);
      await cr.connect(verifier).verifyClaim(id, ethers.id("r-r"), 90);
      await cr.connect(insurer).approveClaim(id, 100n, ethers.id("ok-r"));
      await token.setVault(await vault.getAddress());
      await token.setClaim(id);
      await expect(vault.settleClaim(id)).to.be.revertedWithCustomError(vault, "ReentrancyGuardReentrantCall");
    });
  });
});
