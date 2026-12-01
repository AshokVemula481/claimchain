import { LOCAL_CHAIN_ID } from "@/contracts";

export type DataSource = "mock" | "chain";

const DEFAULT_CHAIN_ID = LOCAL_CHAIN_ID;
const DEFAULT_RPC_URL = "http://127.0.0.1:8545";

function envValue(value: string | undefined): string {
  return value?.trim() ?? "";
}

export function getDataSource(): DataSource {
  return envValue(process.env.NEXT_PUBLIC_DATA_SOURCE).toLowerCase() === "chain" ? "chain" : "mock";
}

export function isChainMode(): boolean {
  return getDataSource() === "chain";
}

export function getChainId(): number {
  const configured = Number(envValue(process.env.NEXT_PUBLIC_CHAIN_ID));
  return Number.isSafeInteger(configured) && configured > 0 ? configured : DEFAULT_CHAIN_ID;
}

export function getRpcUrl(): string {
  return envValue(process.env.NEXT_PUBLIC_RPC_URL) || DEFAULT_RPC_URL;
}

export function getChainConfig(): {
  dataSource: DataSource;
  chainId: number;
  rpcUrl: string;
} {
  return {
    dataSource: getDataSource(),
    chainId: getChainId(),
    rpcUrl: getRpcUrl(),
  };
}
