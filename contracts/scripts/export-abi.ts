import * as fs from "node:fs/promises";
import * as path from "node:path";
import hre from "hardhat";

export const GENERATED_HEADER = "// GENERATED FILE, DO NOT EDIT";

const CONTRACTS = [
  {
    artifact: "contracts/RoleManager.sol:RoleManager",
    fileName: "RoleManagerAbi.ts",
    exportName: "roleManagerAbi",
  },
  {
    artifact: "contracts/PolicyRegistry.sol:PolicyRegistry",
    fileName: "PolicyRegistryAbi.ts",
    exportName: "policyRegistryAbi",
  },
  {
    artifact: "contracts/ClaimRegistry.sol:ClaimRegistry",
    fileName: "ClaimRegistryAbi.ts",
    exportName: "claimRegistryAbi",
  },
  {
    artifact: "contracts/PayoutVault.sol:PayoutVault",
    fileName: "PayoutVaultAbi.ts",
    exportName: "payoutVaultAbi",
  },
  {
    artifact: "contracts/mocks/MockUSDC.sol:MockUSDC",
    fileName: "MockUSDCAbi.ts",
    exportName: "mockUsdcAbi",
  },
] as const;

const ADDRESS_FIELDS = [
  "RoleManager",
  "PolicyRegistry",
  "ClaimRegistry",
  "PayoutVault",
  "MockUSDC",
  "PayoutAsset",
] as const;

type AddressField = (typeof ADDRESS_FIELDS)[number];

const SEPOLIA_CHAIN_ID = 11155111;
const LOCAL_CHAIN_ID = 31337;

const CLAIM_STATUS = [
  "submitted",
  "under_verification",
  "info_requested",
  "verified",
  "approved",
  "rejected",
  "paid",
] as const;

const POLICY_STATUS = ["active", "pending", "expired", "lapsed"] as const;

const POLICY_TYPE = ["health", "vehicle", "life", "property"] as const;

interface DeploymentFile {
  deployer?: unknown;
  admin?: unknown;
  deployedAt?: unknown;
  addresses?: Record<string, unknown>;
}

interface DeploymentRecord {
  network: "sepolia" | "local";
  chainId: number;
  deployer?: `0x${string}`;
  admin?: `0x${string}`;
  deployedAt?: string;
  addresses: Partial<Record<AddressField, `0x${string}`>>;
}

function indent(level: number): string {
  return "  ".repeat(level);
}

function isIdentifier(value: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(value);
}

function serialize(value: unknown, level = 0): string {
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const entries = value.map(
      (item) => `${indent(level + 1)}${serialize(item, level + 1)},`,
    );
    return `[\n${entries.join("\n")}\n${indent(level)}]`;
  }

  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value).map(([key, item]) => {
      const property = isIdentifier(key) ? key : JSON.stringify(key);
      return `${indent(level + 1)}${property}: ${serialize(item, level + 1)},`;
    });
    return entries.length === 0
      ? "{}"
      : `{\n${entries.join("\n")}\n${indent(level)}}`;
  }

  return JSON.stringify(value) ?? "undefined";
}

function asAddress(value: unknown, field: string): `0x${string}` {
  if (typeof value !== "string" || !/^0x[a-fA-F0-9]{40}$/.test(value)) {
    throw new Error(`Invalid ${field} address in deployment file`);
  }
  return value as `0x${string}`;
}

async function readDeployment(network: string): Promise<DeploymentFile | undefined> {
  const file = path.join(
    __dirname,
    "..",
    "deployments",
    `${network}.json`,
  );
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as DeploymentFile;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

function toDeploymentRecord(
  network: "sepolia" | "local",
  chainId: number,
  file: DeploymentFile | undefined,
): DeploymentRecord | undefined {
  if (!file) return undefined;

  const addresses: DeploymentRecord["addresses"] = {};
  for (const field of ADDRESS_FIELDS) {
    const value = file.addresses?.[field];
    if (value !== undefined) {
      addresses[field] = asAddress(value, field);
    }
  }

  return {
    network,
    chainId,
    ...(file.deployer !== undefined
      ? { deployer: asAddress(file.deployer, "deployer") }
      : {}),
    ...(file.admin !== undefined ? { admin: asAddress(file.admin, "admin") } : {}),
    ...(typeof file.deployedAt === "string"
      ? { deployedAt: file.deployedAt }
      : {}),
    addresses,
  };
}

function abiModule(exportName: string, abi: unknown[]): string {
  return `${GENERATED_HEADER}\n\nexport const ${exportName} = ${serialize(abi)} as const;\n`;
}

function enumConstant(
  name: string,
  values: readonly string[],
  valueType: string,
): string {
  const entries = values.map(
    (value, index) => `  ${value}: ${index},`,
  );
  const fromContract = values.map((value) => `  "${value}",`);
  return [
    `export const ${name}_TO_CONTRACT = {`,
    ...entries,
    "} as const;",
    "",
    `export type ${valueType} = keyof typeof ${name}_TO_CONTRACT;`,
    "",
    `export const ${name}_FROM_CONTRACT: readonly ${valueType}[] = [`,
    ...fromContract,
    "] as const;",
  ].join("\n");
}

function enumsModule(): string {
  const sections = [
    enumConstant("CLAIM_STATUS", CLAIM_STATUS, "ClaimStatusKey"),
    enumConstant("POLICY_STATUS", POLICY_STATUS, "PolicyStatusKey"),
    enumConstant("POLICY_TYPE", POLICY_TYPE, "PolicyTypeKey"),
  ];
  return `${GENERATED_HEADER}\n\n${sections.join("\n\n")}\n`;
}

function deploymentsModule(
  deployments: Record<number, DeploymentRecord | undefined>,
): string {
  return `${GENERATED_HEADER}

export const SEPOLIA_CHAIN_ID = ${SEPOLIA_CHAIN_ID};
export const LOCAL_CHAIN_ID = ${LOCAL_CHAIN_ID};

export type ContractName =
${ADDRESS_FIELDS.map((field) => `  | "${field}"`).join("\n")};

export interface ChainDeployment {
  network: "sepolia" | "local";
  chainId: number;
  deployer?: \`0x\${string}\`;
  admin?: \`0x\${string}\`;
  deployedAt?: string;
  addresses: Partial<Record<ContractName, \`0x\${string}\`>>;
}

export const DEPLOYMENTS: Record<number, ChainDeployment | undefined> = ${serialize(deployments)};

export const SEPOLIA_ADDRESSES = DEPLOYMENTS[SEPOLIA_CHAIN_ID]?.addresses;
export const LOCAL_ADDRESSES = DEPLOYMENTS[LOCAL_CHAIN_ID]?.addresses;

export function getDeployment(chainId: number): ChainDeployment | undefined {
  return DEPLOYMENTS[chainId];
}

export function getContractAddresses(
  chainId: number,
): ChainDeployment["addresses"] | undefined {
  return getDeployment(chainId)?.addresses;
}
`;
}

function indexModule(): string {
  const abiExports = CONTRACTS.map(
    (contract) =>
      `export { ${contract.exportName} } from "./${contract.fileName.replace(/\.ts$/, "")}";`,
  );
  return `${GENERATED_HEADER}\n\n${abiExports.join("\n")}\nexport * from "./deployments";\nexport * from "./enums";\n`;
}

async function writeIfChanged(file: string, content: string): Promise<void> {
  const previous = await fs.readFile(file, "utf8").catch(() => undefined);
  if (previous !== content) {
    await fs.writeFile(file, content, "utf8");
  }
}

export async function exportAbi(): Promise<string[]> {
  const contractsRoot = path.resolve(__dirname, "..");
  const outputDir = path.resolve(contractsRoot, "..", "src", "contracts");
  await fs.mkdir(outputDir, { recursive: true });

  const outputs: Array<[string, string]> = [];
  for (const contract of CONTRACTS) {
    const artifact = await hre.artifacts.readArtifact(contract.artifact);
    outputs.push([
      contract.fileName,
      abiModule(contract.exportName, artifact.abi as unknown[]),
    ]);
  }

  const [sepolia, local] = await Promise.all([
    readDeployment("sepolia"),
    readDeployment("local"),
  ]);
  const deployments: Record<number, DeploymentRecord | undefined> = {
    [SEPOLIA_CHAIN_ID]: toDeploymentRecord("sepolia", SEPOLIA_CHAIN_ID, sepolia),
    [LOCAL_CHAIN_ID]: toDeploymentRecord("local", LOCAL_CHAIN_ID, local),
  };

  outputs.push(["deployments.ts", deploymentsModule(deployments)]);
  outputs.push(["enums.ts", enumsModule()]);
  outputs.push(["index.ts", indexModule()]);

  for (const [fileName, content] of outputs) {
    await writeIfChanged(path.join(outputDir, fileName), content);
  }

  return outputs.map(([fileName]) => path.join(outputDir, fileName));
}
