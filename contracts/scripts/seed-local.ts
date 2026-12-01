import hre from "hardhat";
import {
  getLocalSigners,
  localAddress,
  readLocalDeployment,
  requireLocalNetwork,
} from "./local-utils";

const USDC_DECIMALS = 1_000_000n;

function usdc(amount: number): bigint {
  return BigInt(amount) * USDC_DECIMALS;
}

function contentHash(label: string): string {
  return hre.ethers.keccak256(hre.ethers.toUtf8Bytes(label));
}

const SAMPLE_POLICIES = [
  { type: 0, coverage: 50_000, premium: 1_200, label: "health" },
  { type: 1, coverage: 30_000, premium: 900, label: "vehicle" },
  { type: 2, coverage: 100_000, premium: 2_400, label: "life" },
] as const;

async function main() {
  await requireLocalNetwork();

  const deployment = await readLocalDeployment();
  const policyRegistryAddress = localAddress(deployment, "PolicyRegistry");
  const claimRegistryAddress = localAddress(deployment, "ClaimRegistry");
  const { insurer, customer } = await getLocalSigners();

  const policyRegistry = await hre.ethers.getContractAt(
    "PolicyRegistry",
    policyRegistryAddress,
    insurer,
  );
  const claimRegistry = await hre.ethers.getContractAt(
    "ClaimRegistry",
    claimRegistryAddress,
    customer,
  );

  const existingPolicies = await policyRegistry.policyCount();
  if (existingPolicies !== 0n) {
    throw new Error(
      `PolicyRegistry already contains ${existingPolicies} policies; start a fresh local node`,
    );
  }

  const latest = await hre.ethers.provider.getBlock("latest");
  if (!latest) {
    throw new Error("Unable to read the latest local block");
  }

  const startDate = BigInt(latest.timestamp - 86_400);
  const endDate = BigInt(latest.timestamp + 365 * 86_400);
  const policyIds: bigint[] = [];

  for (const policy of SAMPLE_POLICIES) {
    const termsHash = contentHash(
      `claimchain:local:policy:${policy.label}:${policy.coverage}:${policy.premium}`,
    );
    const tx = await policyRegistry.issuePolicy(
      customer.address,
      policy.type,
      usdc(policy.coverage),
      usdc(policy.premium),
      startDate,
      endDate,
      termsHash,
    );
    await tx.wait();
    const id = await policyRegistry.policyCount();
    policyIds.push(id);
    console.log(`Issued ${policy.label} policy #${id} to customer #3`);
  }

  const incidentHash = contentHash("claimchain:local:demo-incident");
  const documentHashes = [
    contentHash("claimchain:local:demo-document-invoice"),
    contentHash("claimchain:local:demo-document-photo"),
  ];

  const claimTx = await claimRegistry.submitClaim(
    policyIds[0],
    usdc(1_500),
    incidentHash,
    documentHashes,
  );
  await claimTx.wait();

  const policyCount = await policyRegistry.policyCount();
  const claimCount = await claimRegistry.claimCount();
  if (policyCount !== 3n || claimCount !== 1n) {
    throw new Error(`Unexpected seed result: ${policyCount} policies, ${claimCount} claims`);
  }

  console.log(`Seeded ${policyCount} policies for customer #3`);
  console.log(`Customer #3 submitted claim #${claimCount} on policy #${policyIds[0]}`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Local seed failed: ${message}`);
  process.exitCode = 1;
});
