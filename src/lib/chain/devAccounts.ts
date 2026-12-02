// LOCAL DEMO ONLY — these are the well-known public Hardhat development keys.
// They are deliberately committed so the local demo can sign transactions
// without a browser wallet. Never use them on a public network or with funds.
import { LOCAL_CHAIN_ID } from "@/contracts";
import { getChainId, getDataSource } from "./config";
import type { Role } from "@/types";

export interface DevAccount {
  id: "admin" | "insurer" | "verifier" | "customer";
  label: string;
  role: Role;
  address: string;
  privateKey: string;
}

export type DevAccountId = DevAccount["id"];

export const DEV_ACCOUNTS: readonly DevAccount[] = [
  {
    id: "admin",
    label: "Admin",
    role: "admin",
    address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
    privateKey: "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  {
    id: "insurer",
    label: "Insurer",
    role: "insurer",
    address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    privateKey: "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  },
  {
    id: "verifier",
    label: "Verifier",
    role: "verifier",
    address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    privateKey: "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  },
  {
    id: "customer",
    label: "Customer",
    role: "customer",
    address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    privateKey: "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  },
] as const;

/**
 * The dev wallet is only exposed for the local Hardhat chain. It must never be
 * selectable in production builds or on a non-local data source.
 */
export function isDevWalletAvailable(): boolean {
  return (
    getDataSource() === "chain" &&
    getChainId() === LOCAL_CHAIN_ID &&
    process.env.NODE_ENV !== "production"
  );
}

export function getDevAccount(accountId: string | undefined): DevAccount | undefined {
  if (!accountId) return undefined;
  return DEV_ACCOUNTS.find((account) => account.id === accountId);
}

export function getDevAccountByAddress(address: string | undefined): DevAccount | undefined {
  if (!address) return undefined;
  const normalized = address.trim().toLowerCase();
  return DEV_ACCOUNTS.find((account) => account.address.toLowerCase() === normalized);
}
