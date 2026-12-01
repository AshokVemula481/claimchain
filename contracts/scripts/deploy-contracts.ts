import * as fs from "node:fs/promises";
import * as path from "node:path";
import hre from "hardhat";

export interface DeploymentRecord {
  address: string;
  transactionHash: string;
  blockNumber: number;
  constructorArguments: unknown[];
}

export interface ContractDeployment extends DeploymentRecord {
  [key: string]: unknown;
}

export interface DeployOptions {
  adminAddress?: string;
  payoutAssetAddress?: string;
  persist?: boolean;
}

export interface DeployResult {
  network: string;
  chainId: number;
  deployer: string;
  admin: string;
  timestamp: string;
  addresses: Record<string, string>;
  contracts: Record<string, ContractDeployment>;
  deploymentFile?: string;
}

async function deployContract(
  name: string,
  args: unknown[],
): Promise<ContractDeployment> {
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
    constructorArguments: args,
  };
}

export async function deployContracts(
  options: DeployOptions = {},
): Promise<DeployResult> {
  const network = hre.network.name;
  const [deployer] = await hre.ethers.getSigners();
  const chainInfo = await hre.ethers.provider.getNetwork();
  const admin = hre.ethers.getAddress(
    options.adminAddress ?? process.env.ADMIN_ADDRESS ?? deployer.address,
  );
  const configuredAsset =
    options.payoutAssetAddress ?? process.env.PAYOUT_ASSET_ADDRESS;
  const payoutAssetAddress = configuredAsset
    ? hre.ethers.getAddress(configuredAsset)
    : undefined;
  const demoNetworks = new Set(["hardhat", "localhost", "local", "sepolia"]);
  const autoMintNetworks = new Set(["hardhat", "localhost", "local"]);

  if (!demoNetworks.has(network) && !payoutAssetAddress) {
    throw new Error(
      `MockUSDC deploy is only allowed on hardhat/localhost/local/sepolia; set PAYOUT_ASSET_ADDRESS for ${network}`,
    );
  }

  const roleManager = await deployContract("RoleManager", [admin]);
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

  if (mockUsdc && autoMintNetworks.has(network) && admin === deployer.address) {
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

  const timestamp = new Date().toISOString();
  const addresses: Record<string, string> = {
    RoleManager: roleManager.address,
    PolicyRegistry: policyRegistry.address,
    ClaimRegistry: claimRegistry.address,
    ...(mockUsdc ? { MockUSDC: mockUsdc.address } : {}),
    PayoutVault: payoutVault.address,
    PayoutAsset: assetAddress,
  };

  const contracts: DeployResult["contracts"] = {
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
  };

  const result: DeployResult = {
    network,
    chainId: Number(chainInfo.chainId),
    deployer: deployer.address,
    admin,
    timestamp,
    addresses,
    contracts,
  };

  if (options.persist !== false) {
    const contractsRoot = path.resolve(__dirname, "..");
    const deploymentsDir = path.join(contractsRoot, "deployments");
    const deploymentFile = path.join(deploymentsDir, `${network}.json`);
    await fs.mkdir(deploymentsDir, { recursive: true });
    await fs.writeFile(
      deploymentFile,
      `${JSON.stringify(
        {
          ...result,
          deployedAt: timestamp,
        },
        null,
        2,
      )}\n`,
      "utf8",
    );
    result.deploymentFile = path.relative(contractsRoot, deploymentFile);
  }

  console.log(`Deployed RoleManager on ${network}: ${roleManager.address}`);
  console.log(`Deployed PolicyRegistry on ${network}: ${policyRegistry.address}`);
  console.log(`Deployed ClaimRegistry on ${network}: ${claimRegistry.address}`);
  if (mockUsdc) console.log(`Deployed MockUSDC on ${network}: ${mockUsdc.address}`);
  console.log(`Deployed PayoutVault on ${network}: ${payoutVault.address}`);
  console.log(`Payout asset: ${assetAddress}`);
  console.log(`PolicyRegistry.claimRegistry set to ${claimRegistry.address}`);
  console.log(`ClaimRegistry.payoutVault set to ${payoutVault.address}`);
  if (result.deploymentFile) {
    console.log(`Saved deployment to ${result.deploymentFile}`);
  }

  return result;
}
