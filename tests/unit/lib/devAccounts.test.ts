import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEV_ACCOUNTS,
  getDevAccount,
  getDevAccountByAddress,
  isDevWalletAvailable,
} from "@/lib/chain/devAccounts";

const EXPECTED = [
  {
    id: "admin",
    role: "admin",
    address: "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266",
  },
  {
    id: "insurer",
    role: "insurer",
    address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
  },
  {
    id: "verifier",
    role: "verifier",
    address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
  },
  {
    id: "customer",
    role: "customer",
    address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
  },
] as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("devAccounts", () => {
  it("maps the four public Hardhat accounts to their roles", () => {
    expect(DEV_ACCOUNTS).toHaveLength(4);
    expect(DEV_ACCOUNTS.map(({ id, role, address }) => ({ id, role, address }))).toEqual(
      EXPECTED.map((account) => ({ ...account })),
    );
    for (const account of DEV_ACCOUNTS) {
      expect(account.privateKey).toMatch(/^0x[0-9a-f]{64}$/);
    }
  });

  it("looks up accounts by id and address, case-insensitively", () => {
    expect(getDevAccount("verifier")?.address).toBe("0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC");
    expect(getDevAccount("missing")).toBeUndefined();
    expect(getDevAccount(undefined)).toBeUndefined();
    expect(getDevAccountByAddress("0x70997970c51812dc3a010c7d01b50e0d17dc79c8")?.id).toBe(
      "insurer",
    );
    expect(getDevAccountByAddress("0x0000000000000000000000000000000000000000")).toBeUndefined();
  });

  it("only enables the dev wallet for chain mode, chain 31337, outside production", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "31337");

    vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "mock");
    expect(isDevWalletAvailable()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "chain");
    expect(isDevWalletAvailable()).toBe(true);

    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "11155111");
    expect(isDevWalletAvailable()).toBe(false);

    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "31337");
    vi.stubEnv("NODE_ENV", "production");
    expect(isDevWalletAvailable()).toBe(false);
  });
});
