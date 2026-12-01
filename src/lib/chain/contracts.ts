import { Contract, type Provider } from "ethers";
import {
  claimRegistryAbi,
  getDeployment,
  mockUsdcAbi,
  payoutVaultAbi,
  policyRegistryAbi,
  roleManagerAbi,
  type ChainDeployment,
  type ContractName,
} from "@/contracts";
import { ServiceError } from "@/services/base";
import { getChainConfig } from "./config";
import { getProvider } from "./provider";

export interface ChainContracts {
  chainId: number;
  roleManager: Contract;
  policyRegistry: Contract;
  claimRegistry: Contract;
  payoutVault: Contract;
  payoutAsset: Contract;
}

function requireAddress(
  addresses: ChainDeployment["addresses"],
  name: ContractName,
  chainId: number,
): string {
  const address = addresses[name];
  if (!address) {
    throw new ServiceError(
      `No ${name} address is configured for chain ${chainId}. Run npm run chain:up and restart the app.`,
      "CONFIG_ERROR",
    );
  }
  return address;
}

export function getChainContracts(provider: Provider = getProvider()): ChainContracts {
  const { chainId } = getChainConfig();
  const deployment = getDeployment(chainId);
  if (!deployment || !deployment.addresses) {
    throw new ServiceError(
      `No deployment is configured for chain ${chainId}. Run npm run chain:up, then set NEXT_PUBLIC_CHAIN_ID to 31337.`,
      "CONFIG_ERROR",
    );
  }

  const addresses = deployment.addresses;
  return {
    chainId,
    roleManager: new Contract(
      requireAddress(addresses, "RoleManager", chainId),
      roleManagerAbi,
      provider,
    ),
    policyRegistry: new Contract(
      requireAddress(addresses, "PolicyRegistry", chainId),
      policyRegistryAbi,
      provider,
    ),
    claimRegistry: new Contract(
      requireAddress(addresses, "ClaimRegistry", chainId),
      claimRegistryAbi,
      provider,
    ),
    payoutVault: new Contract(
      requireAddress(addresses, "PayoutVault", chainId),
      payoutVaultAbi,
      provider,
    ),
    payoutAsset: new Contract(
      requireAddress(addresses, "PayoutAsset", chainId),
      mockUsdcAbi,
      provider,
    ),
  };
}
