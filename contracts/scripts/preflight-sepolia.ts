import "dotenv/config";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { ethers, type InterfaceAbi } from "ethers";

const EXPECTED_CHAIN_ID = 11155111n;
const WIRING_GAS = 120_000n;
const GAS_BUFFER_PERCENT = 20n;

interface Artifact {
  abi: InterfaceAbi;
  bytecode: string;
}

interface DeploySpec {
  name: string;
  artifactPath: string;
  args: string[];
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

function optionalAddress(value: string | undefined, name: string): string | undefined {
  if (!value?.trim()) return undefined;
  try {
    return ethers.getAddress(value.trim());
  } catch {
    throw new Error(`${name} is not a valid address`);
  }
}

async function readArtifact(contractsRoot: string, relativePath: string): Promise<Artifact> {
  const file = path.join(contractsRoot, "artifacts", relativePath);
  return JSON.parse(await fs.readFile(file, "utf8")) as Artifact;
}

async function main() {
  const missing = ["SEPOLIA_RPC_URL", "DEPLOYER_PRIVATE_KEY"].filter(
    (name) => !process.env[name]?.trim(),
  );
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  const rpcUrl = requireEnv("SEPOLIA_RPC_URL");
  const privateKey = requireEnv("DEPLOYER_PRIVATE_KEY");
  const provider = new ethers.JsonRpcProvider(rpcUrl);
  let wallet: ethers.Wallet;
  try {
    wallet = new ethers.Wallet(privateKey, provider);
  } catch {
    throw new Error("DEPLOYER_PRIVATE_KEY is invalid");
  }

  const admin = optionalAddress(process.env.ADMIN_ADDRESS, "ADMIN_ADDRESS") ?? wallet.address;
  const payoutAsset = optionalAddress(
    process.env.PAYOUT_ASSET_ADDRESS,
    "PAYOUT_ASSET_ADDRESS",
  );

  const network = await provider.getNetwork();
  if (network.chainId !== EXPECTED_CHAIN_ID) {
    throw new Error(
      `Expected chain id ${EXPECTED_CHAIN_ID}, got ${network.chainId}`,
    );
  }

  const contractsRoot = path.resolve(__dirname, "..");
  const placeholder = wallet.address;
  const specs: DeploySpec[] = [
    {
      name: "RoleManager",
      artifactPath: "contracts/RoleManager.sol/RoleManager.json",
      args: [admin],
    },
    {
      name: "PolicyRegistry",
      artifactPath: "contracts/PolicyRegistry.sol/PolicyRegistry.json",
      args: [placeholder],
    },
    {
      name: "ClaimRegistry",
      artifactPath: "contracts/ClaimRegistry.sol/ClaimRegistry.json",
      args: [placeholder, placeholder],
    },
  ];
  if (!payoutAsset) {
    specs.push({
      name: "MockUSDC",
      artifactPath: "contracts/mocks/MockUSDC.sol/MockUSDC.json",
      args: [placeholder],
    });
  }
  specs.push({
    name: "PayoutVault",
    artifactPath: "contracts/PayoutVault.sol/PayoutVault.json",
    args: [placeholder, placeholder, payoutAsset ?? placeholder],
  });

  let deploymentGas = WIRING_GAS;
  for (const spec of specs) {
    const artifact = await readArtifact(contractsRoot, spec.artifactPath);
    const initCode = `${artifact.bytecode}${new ethers.Interface(artifact.abi)
      .encodeDeploy(spec.args)
      .slice(2)}`;
    deploymentGas += await provider.estimateGas({
      from: wallet.address,
      data: initCode,
    });
  }

  const balance = await provider.getBalance(wallet.address);
  const feeData = await provider.getFeeData();
  const gasPrice = feeData.maxFeePerGas ?? feeData.gasPrice ?? 0n;
  const estimatedCost = (deploymentGas * gasPrice * (100n + GAS_BUFFER_PERCENT)) / 100n;
  const minimumBalance = ethers.parseEther(process.env.MIN_DEPLOYER_BALANCE_ETH ?? "0.01");
  const requiredBalance = estimatedCost > minimumBalance ? estimatedCost : minimumBalance;

  console.log(`Network: Sepolia (chain id ${network.chainId})`);
  console.log(`Deployer: ${wallet.address}`);
  console.log(`ETH balance: ${ethers.formatEther(balance)}`);
  console.log(`Admin: ${admin}`);
  console.log(`Estimated total deployment gas: ${deploymentGas.toString()}`);
  console.log(`Estimated deployment cost: ${ethers.formatEther(estimatedCost)} ETH`);

  if (balance < requiredBalance) {
    throw new Error(
      `Deployer balance is below the estimated ${ethers.formatEther(requiredBalance)} ETH requirement`,
    );
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`Sepolia preflight failed: ${message}`);
  process.exitCode = 1;
});
