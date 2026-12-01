import hre from "hardhat";
import {
  DEMO_USDC_AMOUNT,
  DEV_ACCOUNTS,
  getLocalSigners,
  localAddress,
  readLocalDeployment,
  requireLocalNetwork,
} from "./local-utils";

function check(label: string, condition: boolean, detail?: string): void {
  if (!condition) {
    throw new Error(`${label} FAILED${detail ? `: ${detail}` : ""}`);
  }
  console.log(`PASS ${label}${detail ? `: ${detail}` : ""}`);
}

async function main() {
  await requireLocalNetwork();

  const deployment = await readLocalDeployment();
  const roleManagerAddress = localAddress(deployment, "RoleManager");
  const policyRegistryAddress = localAddress(deployment, "PolicyRegistry");
  const claimRegistryAddress = localAddress(deployment, "ClaimRegistry");
  const payoutVaultAddress = localAddress(deployment, "PayoutVault");
  const mockUsdcAddress = localAddress(deployment, "MockUSDC");

  const { admin, insurer, verifier, customer } = await getLocalSigners();
  const roleManager = await hre.ethers.getContractAt("RoleManager", roleManagerAddress);
  const policyRegistry = await hre.ethers.getContractAt("PolicyRegistry", policyRegistryAddress);
  const claimRegistry = await hre.ethers.getContractAt("ClaimRegistry", claimRegistryAddress);
  const payoutVault = await hre.ethers.getContractAt("PayoutVault", payoutVaultAddress);
  const usdc = await hre.ethers.getContractAt("MockUSDC", mockUsdcAddress);

  check("account #0 is admin", await roleManager.isAdmin(admin.address), admin.address);
  check("account #1 is insurer", await roleManager.isInsurer(insurer.address), insurer.address);
  check("account #2 is verifier", await roleManager.isVerifier(verifier.address), verifier.address);
  check(
    "account #3 has no operator role",
    !(await roleManager.isInsurer(customer.address)) &&
      !(await roleManager.isVerifier(customer.address)) &&
      !(await roleManager.isAdmin(customer.address)),
    customer.address,
  );

  const [insurerDeposit, vaultBalance, policyCount, claimCount] = await Promise.all([
    payoutVault.insurerBalances(insurer.address),
    usdc.balanceOf(payoutVaultAddress),
    policyRegistry.policyCount(),
    claimRegistry.claimCount(),
  ]);

  check(
    "insurer #1 vault balance",
    insurerDeposit === DEMO_USDC_AMOUNT,
    `${insurerDeposit} base units`,
  );
  check(
    "PayoutVault MockUSDC balance",
    vaultBalance >= DEMO_USDC_AMOUNT,
    `${vaultBalance} base units`,
  );
  check("policy count is 3", policyCount === 3n, policyCount.toString());
  check("claim count is 1", claimCount === 1n, claimCount.toString());

  const claim = await claimRegistry.getClaim(1);
  check("claim #1 is in Submitted status", claim.status === 0n, claim.status.toString());

  console.log("Local chain verification complete.");
  console.log(`Role accounts: admin=${DEV_ACCOUNTS.admin} insurer=${DEV_ACCOUNTS.insurer} verifier=${DEV_ACCOUNTS.verifier} customer=${DEV_ACCOUNTS.customer}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Local verification failed: ${message}`);
  process.exitCode = 1;
});
