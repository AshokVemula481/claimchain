import * as fs from "node:fs/promises";
import * as path from "node:path";
import hre from "hardhat";

export const LOCAL_CHAIN_ID = 31337;
export const DEMO_USDC_AMOUNT = 1_000_000n * 1_000_000n;

/**
 * Standard Hardhat development accounts. These accounts only exist on the
 * disposable local node and must never be used with real funds.
 */
export const DEV_ACCOUNTS = {
  admin: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  insurer: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  verifier: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  customer: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
} as const;

const REQUIRED_ADDRESSES = [
  "RoleManager",
  "PolicyRegistry",
  "ClaimRegistry",
  "PayoutVault",
  "MockUSDC",
  "PayoutAsset",
] as const;

export type LocalAddressName = (typeof REQUIRED_ADDRESSES)[number];

export interface LocalDeployment {
  network?: unknown;
  chainId?: unknown;
  addresses?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface LocalSigners {
  admin: Awaited<ReturnType<typeof hre.ethers.getSigners>>[number];
  insurer: Awaited<ReturnType<typeof hre.ethers.getSigners>>[number];
  verifier: Awaited<ReturnType<typeof hre.ethers.getSigners>>[number];
  customer: Awaited<ReturnType<typeof hre.ethers.getSigners>>[number];
}

export async function requireLocalNetwork(): Promise<void> {
  if (hre.network.name !== "local") {
    throw new Error(
      `This script only runs against the local Hardhat network. Current network: ${hre.network.name}`,
    );
  }

  const network = await hre.ethers.provider.getNetwork();
  if (network.chainId !== BigInt(LOCAL_CHAIN_ID)) {
    throw new Error(
      `Refusing to run against chain ${network.chainId}; expected local chain ${LOCAL_CHAIN_ID}`,
    );
  }
}

export async function readLocalDeployment(): Promise<LocalDeployment> {
  const file = path.resolve(__dirname, "..", "deployments", "local.json");
  const deployment = JSON.parse(await fs.readFile(file, "utf8")) as LocalDeployment;

  if (deployment.chainId !== undefined && Number(deployment.chainId) !== LOCAL_CHAIN_ID) {
    throw new Error(`deployments/local.json has chainId ${deployment.chainId}, expected ${LOCAL_CHAIN_ID}`);
  }

  if (!deployment.addresses) {
    throw new Error("deployments/local.json does not contain addresses");
  }

  for (const name of REQUIRED_ADDRESSES) {
    const value = deployment.addresses[name];
    if (typeof value !== "string" || !/^0x[a-fA-F0-9]{40}$/.test(value)) {
      throw new Error(`deployments/local.json has an invalid ${name} address`);
    }
  }

  return deployment;
}

export function localAddress(deployment: LocalDeployment, name: LocalAddressName): string {
  const value = deployment.addresses?.[name];
  if (typeof value !== "string") {
    throw new Error(`deployments/local.json is missing ${name}`);
  }
  return hre.ethers.getAddress(value);
}

export async function getLocalSigners(): Promise<LocalSigners> {
  const signers = await hre.ethers.getSigners();
  if (signers.length < 4) {
    throw new Error(`Expected at least 4 Hardhat accounts, received ${signers.length}`);
  }

  const [admin, insurer, verifier, customer] = signers;
  const expected = DEV_ACCOUNTS;
  const actual = {
    admin: admin.address,
    insurer: insurer.address,
    verifier: verifier.address,
    customer: customer.address,
  };

  for (const role of Object.keys(expected) as (keyof typeof expected)[]) {
    if (actual[role].toLowerCase() !== expected[role].toLowerCase()) {
      throw new Error(
        `Hardhat account #${role} is ${actual[role]}; expected ${expected[role]}. ` +
          "Start the node with the default Hardhat mnemonic.",
      );
    }
  }

  return { admin, insurer, verifier, customer };
}
