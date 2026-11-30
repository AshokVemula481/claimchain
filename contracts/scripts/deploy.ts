import * as fs from "node:fs/promises";
import * as path from "node:path";
import hre from "hardhat";

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const factory = await hre.ethers.getContractFactory("RoleManager");
  const roleManager = await factory.deploy(deployer.address);
  await roleManager.waitForDeployment();

  const address = await roleManager.getAddress();
  const deploymentTransaction = roleManager.deploymentTransaction();
  if (!deploymentTransaction) {
    throw new Error("Deployment transaction is unavailable");
  }
  const receipt = await deploymentTransaction.wait();
  if (!receipt) {
    throw new Error("Deployment receipt is unavailable");
  }
  const projectRoot = process.cwd();
  const deploymentsDir = path.join(projectRoot, "deployments");
  const deploymentFile = path.join(
    deploymentsDir,
    `${hre.network.name}.json`,
  );

  await fs.mkdir(deploymentsDir, { recursive: true });
  await fs.writeFile(
    deploymentFile,
    `${JSON.stringify(
      {
        network: hre.network.name,
        contract: "RoleManager",
        address,
        deployer: deployer.address,
        transactionHash: deploymentTransaction.hash,
        blockNumber: receipt.blockNumber,
        deployedAt: new Date().toISOString(),
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(`Deployed RoleManager on ${hre.network.name}: ${address}`);
  console.log(`Saved deployment to ${path.relative(projectRoot, deploymentFile)}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Deployment failed: ${message}`);
  process.exitCode = 1;
});
