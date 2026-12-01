import { expect } from "chai";
import hre from "hardhat";
import { deployContracts } from "../scripts/deploy-contracts";
import { configureDeployment } from "../scripts/setup";
import type { MockUSDC, RoleManager } from "../typechain-types";

const { ethers } = hre;

describe("Deployment scripts", function () {
  const envKeys = ["ADMIN_ADDRESS", "PAYOUT_ASSET_ADDRESS"] as const;
  const originalEnv = new Map<string, string | undefined>();

  beforeEach(function () {
    for (const key of envKeys) {
      originalEnv.set(key, process.env[key]);
      delete process.env[key];
    }
  });

  afterEach(function () {
    for (const key of envKeys) {
      const value = originalEnv.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("deploys on hardhat and applies idempotent setup", async function () {
    const [deployer, insurer, verifier, recipient] = await ethers.getSigners();
    const deployment = await deployContracts({
      adminAddress: deployer.address,
      persist: false,
    });

    expect(deployment.chainId).to.equal(31337);
    expect(deployment.admin).to.equal(deployer.address);
    expect(deployment.contracts.RoleManager.constructorArguments).to.deep.equal([
      deployer.address,
    ]);
    expect(deployment.addresses.PayoutVault).to.be.a("string");

    const roleManager = (await ethers.getContractAt(
      "RoleManager",
      deployment.addresses.RoleManager,
    )) as RoleManager;
    const options = {
      roleManagerAddress: deployment.addresses.RoleManager,
      mockUsdcAddress: deployment.addresses.MockUSDC,
      insurerAddresses: [insurer.address],
      verifierAddresses: [verifier.address],
      mintToAddresses: [recipient.address],
    };

    const first = await configureDeployment(options);
    expect(first.grantedInsurers).to.deep.equal([insurer.address]);
    expect(first.grantedVerifiers).to.deep.equal([verifier.address]);
    expect(await roleManager.isInsurer(insurer.address)).to.equal(true);
    expect(await roleManager.isVerifier(verifier.address)).to.equal(true);

    const usdc = (await ethers.getContractAt(
      "MockUSDC",
      deployment.addresses.MockUSDC,
    )) as MockUSDC;
    expect(await usdc.balanceOf(recipient.address)).to.equal(1_000_000n * 1_000_000n);

    const insurerRole = await roleManager.INSURER_ROLE();
    const verifierRole = await roleManager.VERIFIER_ROLE();
    const insurersBefore = await roleManager.getRoleMemberCount(insurerRole);
    const verifiersBefore = await roleManager.getRoleMemberCount(verifierRole);

    const second = await configureDeployment(options);
    expect(second.grantedInsurers).to.have.length(0);
    expect(second.grantedVerifiers).to.have.length(0);
    expect(second.skippedInsurers).to.deep.equal([insurer.address]);
    expect(second.skippedVerifiers).to.deep.equal([verifier.address]);
    expect(await roleManager.getRoleMemberCount(insurerRole)).to.equal(insurersBefore);
    expect(await roleManager.getRoleMemberCount(verifierRole)).to.equal(verifiersBefore);
  });
});
