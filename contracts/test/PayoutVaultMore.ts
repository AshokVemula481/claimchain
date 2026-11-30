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
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const usdc = await MockUSDC.deploy(await rm.getAddress());
  const PayoutVault = await ethers.getContractFactory("PayoutVault");
  const vault = await PayoutVault.deploy(await rm.getAddress(), await cr.getAddress(), await usdc.getAddress());
  await cr.connect(admin).setPayoutVault(await vault.getAddress());
  const now = await time.latest();
  await pr.connect(insurer).issuePolicy(holder.address, 0, 1_000_000n, 1n, now - 100, now + 100000, ethers.id("terms"));
  await usdc.connect(admin).mint(insurer.address, 10_000_000n);
  await usdc.connect(insurer).approve(await vault.getAddress(), ethers.MaxUint256);
  return { admin, insurer, holder, verifier, stranger, rm, pr, cr, usdc, vault };
}

async function makeApproved(fx: any, amount=100n, salt="s") {
  await fx.cr.connect(fx.holder).submitClaim(1, amount, ethers.id("inc"+salt), [ethers.id("doc"+salt)]);
  const id = await fx.cr.claimCount();
  await fx.cr.connect(fx.insurer).assignVerifier(id, fx.verifier.address);
  await fx.cr.connect(fx.verifier).verifyClaim(id, ethers.id("rep"+salt), 90);
  await fx.cr.connect(fx.insurer).approveClaim(id, amount, ethers.id("ok"+salt));
  return id;
}

describe("PayoutVault branch coverage", function () {
  it("withdraw allows full free balance when no outstanding", async function () {
    const fx = await loadFixture(baseFixture);
    await fx.vault.connect(fx.insurer).depositFunds(500n);
    await fx.vault.connect(fx.insurer).withdrawFunds(500n, fx.insurer.address);
    expect(await fx.vault.insurerBalances(fx.insurer.address)).to.equal(0n);
  });

  it("withdraw reverts when outstanding >= available (freeBalance zero branch)", async function () {
    const fx = await loadFixture(baseFixture);
    await fx.vault.connect(fx.insurer).depositFunds(100n);
    await makeApproved(fx, 100n, "fb");
    await expect(fx.vault.connect(fx.insurer).withdrawFunds(1n, fx.insurer.address))
      .to.be.revertedWithCustomError(fx.vault, "InsufficientInsurerBalance");
  });

  it("canSettle covers settled/status/balance/liquidity/claimant-insurer-zero branches", async function () {
    const fx = await loadFixture(baseFixture);
    expect(await fx.vault.canSettle(999n)).to.equal(false); // catch
    await fx.cr.connect(fx.holder).submitClaim(1, 100n, ethers.id("i"), [ethers.id("d")]);
    expect(await fx.vault.canSettle(1n)).to.equal(false); // not approved
    const id = await makeApproved(fx, 100n, "cs1");
    expect(await fx.vault.canSettle(id)).to.equal(false); // insurer balance
    await fx.vault.connect(fx.insurer).depositFunds(100n);
    expect(await fx.vault.canSettle(id)).to.equal(true);
    await ethers.provider.send("hardhat_impersonateAccount", [fx.vault.target as string]);
    await ethers.provider.send("hardhat_setBalance", [fx.vault.target as string, "0x1000000000000000000"]);
    const vaultSigner = await ethers.getSigner(fx.vault.target as string);
    await fx.usdc.connect(vaultSigner).transfer(fx.stranger.address, 100n);
    await ethers.provider.send("hardhat_stopImpersonatingAccount", [fx.vault.target as string]);
    expect(await fx.vault.canSettle(id)).to.equal(false); // vault liquidity
    await fx.usdc.connect(fx.stranger).transfer(fx.vault.target, 100n); // restore
    await fx.vault.connect(fx.stranger).settleClaim(id);
    expect(await fx.vault.canSettle(id)).to.equal(false); // settled
  });
});
