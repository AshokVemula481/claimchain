import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";

describe("PayoutVault settle reentrancy", function () {
  it("reverts on reentrant settleClaim", async function () {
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
    await cr.connect(holder).submitClaim(1, 100n, ethers.id("i"), [ethers.id("d")]);
    const id = await cr.claimCount();
    await cr.connect(insurer).assignVerifier(id, verifier.address);
    await cr.connect(verifier).verifyClaim(id, ethers.id("r"), 90);
    await cr.connect(insurer).approveClaim(id, 100n, ethers.id("ok"));
    await token.setVault(await vault.getAddress());
    await token.setClaim(id);
    await expect(vault.settleClaim(id)).to.be.revertedWithCustomError(vault, "ReentrancyGuardReentrantCall");
  });
});
