import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture, time } from "@nomicfoundation/hardhat-network-helpers";

async function baseFixture() {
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
  const now = await time.latest();
  await pr.connect(insurer).issuePolicy(holder.address, 0, 1_000_000n, 1n, now - 100, now + 100000, ethers.id("terms"));
  return { admin, insurer, holder, verifier, stranger, rm, pr, cr };
}

async function makeApproved(fx: any, amount=600n, salt="a") {
  await fx.cr.connect(fx.holder).submitClaim(1, amount, ethers.id("inc"+salt), [ethers.id("doc"+salt)]);
  const id = await fx.cr.claimCount();
  await fx.cr.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
  await fx.cr.connect(fx.verifier).verifyClaim(id, ethers.id("rep"+salt), 90);
  await fx.cr.connect(fx.insurer).approveClaim(id, amount, ethers.id("ok"+salt));
  return id;
}

describe("PayoutVault branches", function () {
  it("reverts on insufficient vault liquidity", async function () {
    const fx = await loadFixture(baseFixture);
    const Mock = await ethers.getContractFactory("MockERC20FailTransfer");
    const token = await Mock.deploy();
    const PayoutVault = await ethers.getContractFactory("PayoutVault");
    const vault = await PayoutVault.deploy(fx.rm.target, fx.cr.target, token.target);
    await fx.cr.connect(fx.admin).setPayoutVault(vault.target);
    await token.transfer(fx.insurer.address, 1_000n);
    await token.connect(fx.insurer).approve(vault.target, ethers.MaxUint256);
    await fx.rm.grantRole(await fx.rm.INSURER_ROLE(), fx.insurer.address); // already
    await vault.connect(fx.insurer).depositFunds(1_000n);
    const id = await makeApproved(fx, 600n, "liq");
    // drain actual token balance but keep insurer accounting by making transfer fail? no. Use setFailTransfer to block settlement transfer? That would revert differently.
    // Instead: deploy another token that lets us burn via transfer to 0xdead not possible. We'll impersonate vault and transfer tokens out.
    await ethers.provider.send("hardhat_impersonateAccount", [vault.target as string]);
    await ethers.provider.send("hardhat_setBalance", [vault.target as string, "0x1000000000000000000"]);
    const vaultSigner = await ethers.getSigner(vault.target as string);
    await token.connect(vaultSigner).transfer(fx.stranger.address, 500n);
    await ethers.provider.send("hardhat_stopImpersonatingAccount", [vault.target as string]);
    await expect(vault.settleClaim(id)).to.be.revertedWithCustomError(vault, "InsufficientVaultLiquidity");
  });

  it("deposit reentrancy guard triggers", async function () {
    const fx = await loadFixture(baseFixture);
    const Re = await ethers.getContractFactory("ReenterDepositERC20");
    const token = await Re.deploy();
    const PayoutVault = await ethers.getContractFactory("PayoutVault");
    const vault = await PayoutVault.deploy(fx.rm.target, fx.cr.target, token.target);
    await fx.cr.connect(fx.admin).setPayoutVault(vault.target);
    await token.mint(fx.insurer.address, 1_000n);
    await token.connect(fx.insurer).approve(vault.target, ethers.MaxUint256);
    await token.setVault(vault.target);
    await expect(vault.connect(fx.insurer).depositFunds(100n)).to.be.revertedWithCustomError(vault, "ReentrancyGuardReentrantCall");
  });
});
