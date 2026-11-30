import * as fs from "node:fs/promises";
import * as path from "node:path";
import hre from "hardhat";

interface DeploymentRecord {
  address: string;
  transactionHash: string;
  blockNumber: number;
}

async function deployContract(
  name: string,
  args: unknown[],
): Promise<DeploymentRecord> {
  const factory = await hre.ethers.getContractFactory(name);
  const contract = await factory.deploy(...args);
  await contract.waitForDeployment();

  const deploymentTransaction = contract.deploymentTransaction();
  if (!deploymentTransaction) {
    throw new Error(`${name} deployment transaction is unavailable`);
  }
  const receipt = await deploymentTransaction.wait();
  if (!receipt) {
    throw new Error(`${name} deployment receipt is unavailable`);
  }

  return {
    address: await contract.getAddress(),
    transactionHash: deploymentTransaction.hash,
    blockNumber: receipt.blockNumber,
  };
}

async function main() {
  const network = hre.network.name;
  const [deployer] = await hre.ethers.getSigners();
  const demoNetworks = new Set(["hardhat", "localhost", "sepolia"]);
  const payoutAssetAddress = process.env.PAYOUT_ASSET_ADDRESS;

  if (!demoNetworks.has(network) && !payoutAssetAddress) {
    throw new Error(
      `MockUSDC deploy is only allowed on hardhat/localhost/sepolia; set PAYOUT_ASSET_ADDRESS for ${network}`,
    );
  }

  const roleManager = await deployContract("RoleManager", [deployer.address]);
  const policyRegistry = await deployContract("PolicyRegistry", [
    roleManager.address,
  ]);
  const claimRegistry = await deployContract("ClaimRegistry", [
    roleManager.address,
    policyRegistry.address,
  ]);

  const policyRegistryContract = await hre.ethers.getContractAt(
    "PolicyRegistry",
    policyRegistry.address,
  );
  let tx = await policyRegistryContract.setClaimRegistry(claimRegistry.address);
  await tx.wait();

  let mockUsdc: DeploymentRecord | undefined;
  let assetAddress = payoutAssetAddress;
  if (!assetAddress) {
    mockUsdc = await deployContract("MockUSDC", [roleManager.address]);
    assetAddress = mockUsdc.address;
  }

  const payoutVault = await deployContract("PayoutVault", [
    roleManager.address,
    claimRegistry.address,
    assetAddress,
  ]);

  const claimRegistryContract = await hre.ethers.getContractAt(
    "ClaimRegistry",
    claimRegistry.address,
  );
  tx = await claimRegistryContract.setPayoutVault(payoutVault.address);
  await tx.wait();

  if (mockUsdc && (network === "hardhat" || network === "localhost")) {
    const roleManagerContract = await hre.ethers.getContractAt(
      "RoleManager",
      roleManager.address,
    );
    const insurerRole = await roleManagerContract.INSURER_ROLE();
    tx = await roleManagerContract.grantRole(insurerRole, deployer.address);
    await tx.wait();
    const usdc = await hre.ethers.getContractAt("MockUSDC", mockUsdc.address);
    tx = await usdc.mint(deployer.address, 1_000_000n * 1_000_000n);
    await tx.wait();
    tx = await usdc.approve(payoutVault.address, hre.ethers.MaxUint256);
    await tx.wait();
    console.log(`Demo minted 1,000,000 USDC to deployer on ${network}`);
  }

  const projectRoot = process.cwd();
  const deploymentsDir = path.join(projectRoot, "deployments");
  const deploymentFile = path.join(deploymentsDir, `${network}.json`);

  const deployment = {
    network,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    addresses: {
      RoleManager: roleManager.address,
      PolicyRegistry: policyRegistry.address,
      ClaimRegistry: claimRegistry.address,
      ...(mockUsdc ? { MockUSDC: mockUsdc.address } : {}),
      PayoutVault: payoutVault.address,
      PayoutAsset: assetAddress,
    },
    contracts: {
      RoleManager: roleManager,
      PolicyRegistry: {
        ...policyRegistry,
        roleManager: roleManager.address,
        claimRegistry: claimRegistry.address,
      },
      ClaimRegistry: {
        ...claimRegistry,
        roleManager: roleManager.address,
        policyRegistry: policyRegistry.address,
        payoutVault: payoutVault.address,
      },
      ...(mockUsdc
        ? { MockUSDC: { ...mockUsdc, roleManager: roleManager.address } }
        : {}),
      PayoutVault: {
        ...payoutVault,
        roleManager: roleManager.address,
        claimRegistry: claimRegistry.address,
        asset: assetAddress,
      },
    },
  };

  await fs.mkdir(deploymentsDir, { recursive: true });
  await fs.writeFile(
    deploymentFile,
    `${JSON.stringify(deployment, null, 2)}\n`,
    "utf8",
  );

  console.log(`Deployed RoleManager on ${network}: ${roleManager.address}`);
  console.log(`Deployed PolicyRegistry on ${network}: ${policyRegistry.address}`);
  console.log(`Deployed ClaimRegistry on ${network}: ${claimRegistry.address}`);
  if (mockUsdc) console.log(`Deployed MockUSDC on ${network}: ${mockUsdc.address}`);
  console.log(`Deployed PayoutVault on ${network}: ${payoutVault.address}`);
  console.log(`Payout asset: ${assetAddress}`);
  console.log(`PolicyRegistry.claimRegistry set to ${claimRegistry.address}`);
  console.log(`ClaimRegistry.payoutVault set to ${payoutVault.address}`);
  console.log(`Saved deployment to ${path.relative(projectRoot, deploymentFile)}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Deployment failed: ${message}`);
  process.exitCode = 1;
});
