import "dotenv/config";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import hre from "hardhat";
import { configureDeployment, parseAddressList } from "./setup";

interface SavedDeployment {
  addresses?: Record<string, string>;
}

async function main() {
  if (hre.network.name !== "sepolia") {
    throw new Error(`setup:sepolia requires the sepolia network, got ${hre.network.name}`);
  }

  const [adminSigner] = await hre.ethers.getSigners();
  const deploymentFile = path.resolve(__dirname, "..", "deployments", "sepolia.json");
  const deployment = JSON.parse(
    await fs.readFile(deploymentFile, "utf8"),
  ) as SavedDeployment;
  const roleManagerAddress = deployment.addresses?.RoleManager;
  if (!roleManagerAddress) {
    throw new Error(`sepolia.json does not contain a RoleManager address`);
  }

  const result = await configureDeployment({
    roleManagerAddress,
    mockUsdcAddress: deployment.addresses?.MockUSDC,
    insurerAddresses: parseAddressList(process.env.INSURER_ADDRESSES),
    verifierAddresses: parseAddressList(process.env.VERIFIER_ADDRESSES),
    mintToAddresses: parseAddressList(
      process.env.MINT_TO ?? process.env.MINT_TO_ADDRESSES,
    ),
    adminSigner,
  });

  console.log(`Granted INSURER_ROLE to ${result.grantedInsurers.length} address(es)`);
  console.log(`Granted VERIFIER_ROLE to ${result.grantedVerifiers.length} address(es)`);
  console.log(`Skipped ${result.skippedInsurers.length} existing insurer role(s)`);
  console.log(`Skipped ${result.skippedVerifiers.length} existing verifier role(s)`);
  console.log(`Minted demo MockUSDC to ${result.mintedTo.length} address(es)`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Sepolia setup failed: ${message}`);
  process.exitCode = 1;
});
