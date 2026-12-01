import { ethers, type Signer } from "ethers";
import hre from "hardhat";

export interface SetupOptions {
  roleManagerAddress: string;
  mockUsdcAddress?: string;
  insurerAddresses?: readonly string[];
  verifierAddresses?: readonly string[];
  mintToAddresses?: readonly string[];
  mintAmount?: bigint;
  adminSigner?: Signer;
}

export interface SetupResult {
  grantedInsurers: string[];
  grantedVerifiers: string[];
  skippedInsurers: string[];
  skippedVerifiers: string[];
  mintedTo: string[];
}

export function parseAddressList(value: string | undefined): string[] {
  if (!value?.trim()) return [];
  const addresses = new Set<string>();
  for (const entry of value.split(",")) {
    const trimmed = entry.trim();
    if (trimmed) addresses.add(ethers.getAddress(trimmed));
  }
  return [...addresses];
}

function normalizeAddresses(addresses: readonly string[] | undefined): string[] {
  return parseAddressList(addresses?.join(","));
}

export async function configureDeployment(
  options: SetupOptions,
): Promise<SetupResult> {
  const [defaultSigner] = await hre.ethers.getSigners();
  const adminSigner = options.adminSigner ?? defaultSigner;
  const adminAddress = await adminSigner.getAddress();
  const roleManager = await hre.ethers.getContractAt(
    "RoleManager",
    options.roleManagerAddress,
    adminSigner,
  );
  if (!(await roleManager.isAdmin(adminAddress))) {
    throw new Error(`${adminAddress} is not a RoleManager admin`);
  }

  const insurerRole = await roleManager.INSURER_ROLE();
  const verifierRole = await roleManager.VERIFIER_ROLE();
  const result: SetupResult = {
    grantedInsurers: [],
    grantedVerifiers: [],
    skippedInsurers: [],
    skippedVerifiers: [],
    mintedTo: [],
  };

  for (const address of normalizeAddresses(options.insurerAddresses)) {
    if (await roleManager.hasRole(insurerRole, address)) {
      result.skippedInsurers.push(address);
      continue;
    }
    await (await roleManager.grantRole(insurerRole, address)).wait();
    result.grantedInsurers.push(address);
  }

  for (const address of normalizeAddresses(options.verifierAddresses)) {
    if (await roleManager.hasRole(verifierRole, address)) {
      result.skippedVerifiers.push(address);
      continue;
    }
    await (await roleManager.grantRole(verifierRole, address)).wait();
    result.grantedVerifiers.push(address);
  }

  const mintToAddresses = normalizeAddresses(options.mintToAddresses);
  if (mintToAddresses.length > 0 && !options.mockUsdcAddress) {
    console.log("No MockUSDC in deployment; skipping demo mint");
  } else if (options.mockUsdcAddress) {
    const usdc = await hre.ethers.getContractAt(
      "MockUSDC",
      options.mockUsdcAddress,
      adminSigner,
    );
    const amount = options.mintAmount ?? 1_000_000n * 1_000_000n;
    for (const address of mintToAddresses) {
      if (address === ethers.ZeroAddress) continue;
      await (await usdc.mint(address, amount)).wait();
      result.mintedTo.push(address);
    }
  }

  return result;
}
