import { JsonRpcProvider } from "ethers";
import { getChainConfig } from "./config";

let cachedProvider: JsonRpcProvider | undefined;
let cachedKey: string | undefined;

export function getProvider(): JsonRpcProvider {
  const { chainId, rpcUrl } = getChainConfig();
  const key = `${chainId}|${rpcUrl}`;
  if (!cachedProvider || cachedKey !== key) {
    cachedProvider = new JsonRpcProvider(rpcUrl, chainId, { staticNetwork: true });
    cachedKey = key;
  }
  return cachedProvider;
}
