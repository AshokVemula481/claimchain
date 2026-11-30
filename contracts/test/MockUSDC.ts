import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";

describe("MockUSDC", function () {
  async function deployFixture() {
    const [admin, stranger, user] = await ethers.getSigners();
    const RoleManager = await ethers.getContractFactory("RoleManager");
    const rm = await RoleManager.deploy(admin.address);
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const usdc = await MockUSDC.deploy(await rm.getAddress());
    return { admin, stranger, user, rm, usdc };
  }

  it("has 6 decimals and metadata", async function () {
    const { usdc } = await loadFixture(deployFixture);
    expect(await usdc.name()).to.equal("Mock USDC");
    expect(await usdc.symbol()).to.equal("USDC");
    expect(await usdc.decimals()).to.equal(6);
  });

  it("admin can mint; non-admin and zero recipient revert", async function () {
    const { usdc, admin, stranger, user } = await loadFixture(deployFixture);
    await expect(usdc.connect(admin).mint(user.address, 1_000_000n))
      .to.emit(usdc, "Transfer");
    expect(await usdc.balanceOf(user.address)).to.equal(1_000_000n);
    await expect(usdc.connect(stranger).mint(user.address, 1n))
      .to.be.revertedWithCustomError(usdc, "CallerNotAdmin");
    await expect(usdc.connect(admin).mint(ethers.ZeroAddress, 1n))
      .to.be.revertedWithCustomError(usdc, "ZeroRecipient");
  });

  it("reverts on zero role manager", async function () {
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    await expect(MockUSDC.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(MockUSDC, "ZeroRoleManager");
  });
});
