import hre from "hardhat";
import {
  DEMO_USDC_AMOUNT,
  getLocalSigners,
  localAddress,
  readLocalDeployment,
  requireLocalNetwork,
} from "./local-utils";
import { configureDeployment } from "./setup";

async function main() {
  await requireLocalNetwork();

  const deployment = await readLocalDeployment();
  const roleManagerAddress = localAddress(deployment, "RoleManager");
  const mockUsdcAddress = localAddress(deployment, "MockUSDC");
  const payoutVaultAddress = localAddress(deployment, "PayoutVault");
  const { admin, insurer, verifier } = await getLocalSigners();

  const result = await configureDeployment({
    roleManagerAddress,
    mockUsdcAddress,
    insurerAddresses: [insurer.address],
    verifierAddresses: [verifier.address],
    mintToAddresses: [insurer.address],
    mintAmount: DEMO_USDC_AMOUNT,
    adminSigner: admin,
  });

  const usdc = await hre.ethers.getContractAt("MockUSDC", mockUsdcAddress, insurer);
  const vault = await hre.ethers.getContractAt("PayoutVault", payoutVaultAddress, insurer);

  await (await usdc.approve(payoutVaultAddress, DEMO_USDC_AMOUNT)).wait();
  await (await vault.depositFunds(DEMO_USDC_AMOUNT)).wait();

  const [insurerBalance, insurerDeposit, vaultBalance] = await Promise.all([
    usdc.balanceOf(insurer.address),
    vault.insurerBalances(insurer.address),
    usdc.balanceOf(payoutVaultAddress),
  ]);

  if (insurerDeposit !== DEMO_USDC_AMOUNT) {
    throw new Error(
      `Insurer vault balance is ${insurerDeposit}; expected ${DEMO_USDC_AMOUNT}`,
    );
  }

  console.log(`Granted INSURER_ROLE to ${result.grantedInsurers.length} account(s)`);
  console.log(`Granted VERIFIER_ROLE to ${result.grantedVerifiers.length} account(s)`);
  console.log(`Minted demo MockUSDC to ${result.mintedTo.length} account(s)`);
  console.log(`Insurer #1 wallet balance: ${insurerBalance} base units`);
  console.log(`Insurer #1 vault balance: ${insurerDeposit} base units`);
  console.log(`PayoutVault MockUSDC balance: ${vaultBalance} base units`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Local setup failed: ${message}`);
  process.exitCode = 1;
});
