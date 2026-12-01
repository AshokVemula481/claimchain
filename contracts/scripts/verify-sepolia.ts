import "dotenv/config";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import hre from "hardhat";

interface SavedDeployment {
  contracts?: Record<
    string,
    {
      address?: string;
      constructorArguments?: unknown[];
    }
  >;
}

const CONTRACT_PATHS: Record<string, string> = {
  RoleManager: "contracts/RoleManager.sol:RoleManager",
  PolicyRegistry: "contracts/PolicyRegistry.sol:PolicyRegistry",
  ClaimRegistry: "contracts/ClaimRegistry.sol:ClaimRegistry",
  MockUSDC: "contracts/mocks/MockUSDC.sol:MockUSDC",
  PayoutVault: "contracts/PayoutVault.sol:PayoutVault",
};

function isAlreadyVerified(message: string): boolean {
  return /already verified|already verified on|source code already verified/i.test(
    message,
  );
}

async function main() {
  if (hre.network.name !== "sepolia") {
    throw new Error(`verify:sepolia requires the sepolia network, got ${hre.network.name}`);
  }

  const deploymentFile = path.resolve(__dirname, "..", "deployments", "sepolia.json");
  const deployment = JSON.parse(
    await fs.readFile(deploymentFile, "utf8"),
  ) as SavedDeployment;

  for (const [name, contractPath] of Object.entries(CONTRACT_PATHS)) {
    const record = deployment.contracts?.[name];
    if (!record?.address) {
      console.log(`Skipping ${name}: not present in sepolia.json`);
      continue;
    }

    try {
      await hre.run("verify:verify", {
        address: record.address,
        constructorArguments: record.constructorArguments ?? [],
        contract: contractPath,
      });
      console.log(`Verified ${name}: ${record.address}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (isAlreadyVerified(message)) {
        console.log(`Already verified ${name}: ${record.address}`);
        continue;
      }
      throw new Error(`Verification failed for ${name}: ${message}`);
    }
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Sepolia verification failed: ${message}`);
  process.exitCode = 1;
});
