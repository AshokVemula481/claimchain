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
  const [deployer] = await hre.ethers.getSigners();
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
  const setTx = await policyRegistryContract.setClaimRegistry(
    claimRegistry.address,
  );
  await setTx.wait();

  const projectRoot = process.cwd();
  const deploymentsDir = path.join(projectRoot, "deployments");
  const deploymentFile = path.join(
    deploymentsDir,
    `${hre.network.name}.json`,
  );

  const deployment = {
    network: hre.network.name,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    addresses: {
      RoleManager: roleManager.address,
      PolicyRegistry: policyRegistry.address,
      ClaimRegistry: claimRegistry.address,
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
      },
    },
  };

  await fs.mkdir(deploymentsDir, { recursive: true });
  await fs.writeFile(deploymentFile, `${JSON.stringify(deployment, null, 2)}\n`, "utf8");

  console.log(`Deployed RoleManager on ${hre.network.name}: ${roleManager.address}`);
  console.log(
    `Deployed PolicyRegistry on ${hre.network.name}: ${policyRegistry.address}`,
  );
  console.log(
    `Deployed ClaimRegistry on ${hre.network.name}: ${claimRegistry.address}`,
  );
  console.log(`PolicyRegistry.claimRegistry set to ${claimRegistry.address}`);
  console.log(`Saved deployment to ${path.relative(projectRoot, deploymentFile)}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Deployment failed: ${message}`);
  process.exitCode = 1;
});
