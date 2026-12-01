// GENERATED FILE, DO NOT EDIT

export const SEPOLIA_CHAIN_ID = 11155111;
export const LOCAL_CHAIN_ID = 31337;

export type ContractName =
  | "RoleManager"
  | "PolicyRegistry"
  | "ClaimRegistry"
  | "PayoutVault"
  | "MockUSDC"
  | "PayoutAsset";

export interface ChainDeployment {
  network: "sepolia" | "local";
  chainId: number;
  deployer?: `0x${string}`;
  admin?: `0x${string}`;
  deployedAt?: string;
  addresses: Partial<Record<ContractName, `0x${string}`>>;
}

export const DEPLOYMENTS: Record<number, ChainDeployment | undefined> = {
  "31337": {
    network: "local",
    chainId: 31337,
    deployer: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    admin: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    deployedAt: "2026-12-01T08:02:38.456Z",
    addresses: {
      RoleManager: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      PolicyRegistry: "0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512",
      ClaimRegistry: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
      PayoutVault: "0x5FC8d32690cc91D4c39d9d3abcBD16989F875707",
      MockUSDC: "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
      PayoutAsset: "0xDc64a140Aa3E981100a9becA4E685f962f0cF6C9",
    },
  },
  "11155111": undefined,
};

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
