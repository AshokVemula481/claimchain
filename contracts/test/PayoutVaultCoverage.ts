import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";

describe("PayoutVault coverage", function () {
  async function deployFixture() {
    const [admin, insurer, holder, stranger] = await ethers.getSigners();
    const RoleManager = await ethers.getContractFactory("RoleManager");
    const rm = await RoleManager.deploy(admin.address);
    await rm.grantRole(await rm.INSURER_ROLE(), insurer.address);
    const MockCR = await ethers.getContractFactory("MockClaimRegistryForVault");
    const cr = await MockCR.deploy();
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const usdc = await MockUSDC.deploy(await rm.getAddress());
    const PayoutVault = await ethers.getContractFactory("PayoutVault");
    const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await usdc.getAddress());
    await usdc.connect(admin).mint(insurer.address, 1_000_000n);
    await usdc.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
    return { admin, insurer, holder, stranger, rm, cr, usdc, vault };
  }

  it("canSettle false for zero claimant/insurer/amount or non-approved status", async function () {
    const fx = await loadFixture(deployFixture);
    const Approved = 4;
    const Paid = 6;
    await fx.cr.setPayout(1, ethers.ZeroAddress, fx.insurer.address, 100n, Approved);
    expect(await fx.vault.canSettle(1)).to.equal(false);
    await fx.cr.setPayout(2, fx.holder.address, ethers.ZeroAddress, 100n, Approved);
    expect(await fx.vault.canSettle(2)).to.equal(false);
    await fx.cr.setPayout(3, fx.holder.address, fx.insurer.address, 0n, Approved);
    expect(await fx.vault.canSettle(3)).to.equal(false);
    await fx.cr.setPayout(4, fx.holder.address, fx.insurer.address, 100n, Paid);
    expect(await fx.vault.canSettle(4)).to.equal(false);
  });

  it("withdraw reentrancy guard", async function () {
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
    await token.setTarget(insurer.address);
    await expect(vault.connect(insurer).withdrawFunds(50n, insurer.address))
      .to.be.revertedWithCustomError(vault, "ReentrancyGuardReentrantCall");
  });
});
