import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Wallet } from "@/types";
import {
  currentSessionEnvironment,
  sessionMatchesEnvironment,
  useSessionStore,
  walletProviderIsCompatible,
  type SessionEnvironment,
} from "@/store/session";

function makeWallet(provider: Wallet["provider"]): Wallet {
  return {
    address: "0x70997970C51812dc3A010C7d01b50e0d17dc79C8",
    chainId: 31337,
    network: "Hardhat Local",
    balanceEth: 10000,
    provider,
    connectedAt: "2026-01-01T00:00:00.000Z",
    accountId: "insurer",
    role: "insurer",
  };
}

function env(overrides: Partial<SessionEnvironment> = {}): SessionEnvironment {
  return {
    dataSource: "mock",
    chainId: 31337,
    deploymentId: null,
    ...overrides,
  };
}

function resetSession() {
  useSessionStore.setState({
    wallet: null,
    user: null,
    role: "customer",
    isConnecting: false,
    hasHydrated: true,
    sessionEnv: null,
  });
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "mock");
  vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "31337");
  vi.stubEnv("NODE_ENV", "test");
  resetSession();
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetSession();
});

describe("session environment matching", () => {
  it("accepts missing stamps but rejects a different data source", () => {
    expect(sessionMatchesEnvironment(null, env())).toBe(true);
    expect(
      sessionMatchesEnvironment(env({ dataSource: "chain" }), env({ dataSource: "mock" })),
    ).toBe(false);
    expect(
      sessionMatchesEnvironment(env({ dataSource: "chain" }), env({ dataSource: "chain" })),
    ).toBe(true);
  });

  it("clears a chain session when the deployment id changes", () => {
    const stored = env({ dataSource: "chain", deploymentId: "0xaaa" });
    expect(
      sessionMatchesEnvironment(stored, env({ dataSource: "chain", deploymentId: "0xbbb" })),
    ).toBe(false);
    expect(
      sessionMatchesEnvironment(stored, env({ dataSource: "chain", deploymentId: "0xaaa" })),
    ).toBe(true);
    // A temporarily unknown deployment id must not wipe a live session.
    expect(
      sessionMatchesEnvironment(stored, env({ dataSource: "chain", deploymentId: null })),
    ).toBe(true);
  });

  it("derives the current environment from the app config", () => {
    vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "chain");
    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "31337");
    expect(currentSessionEnvironment("0xabc")).toEqual({
      dataSource: "chain",
      chainId: 31337,
      deploymentId: "0xabc",
    });
  });
});

describe("wallet provider compatibility", () => {
  it("allows browser-wallet simulations only in mock mode", () => {
    expect(walletProviderIsCompatible(makeWallet("metamask"))).toBe(true);
    expect(walletProviderIsCompatible(makeWallet("dev"))).toBe(false);
    expect(walletProviderIsCompatible(null)).toBe(true);
  });

  it("allows only dev wallets in local chain mode", () => {
    vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "chain");
    vi.stubEnv("NEXT_PUBLIC_CHAIN_ID", "31337");
    expect(walletProviderIsCompatible(makeWallet("dev"))).toBe(true);
    expect(walletProviderIsCompatible(makeWallet("metamask"))).toBe(false);
  });
});

describe("persisted session clearing", () => {
  it("clears a chain-stamped session when the app runs in mock mode", async () => {
    useSessionStore.setState({
      wallet: makeWallet("metamask"),
      user: null,
      role: "insurer",
      sessionEnv: env({ dataSource: "chain", deploymentId: "0xabc" }),
    });

    await useSessionStore.getState().validateSessionEnvironment();

    const state = useSessionStore.getState();
    expect(state.wallet).toBeNull();
    expect(state.role).toBe("customer");
    expect(state.sessionEnv).toBeNull();
  });

  it("clears a dev wallet when it is no longer available", async () => {
    useSessionStore.setState({
      wallet: makeWallet("dev"),
      role: "insurer",
      sessionEnv: env(),
    });

    await useSessionStore.getState().validateSessionEnvironment();

    expect(useSessionStore.getState().wallet).toBeNull();
  });

  it("stamps the environment for a compatible legacy session", async () => {
    useSessionStore.setState({
      wallet: makeWallet("metamask"),
      role: "insurer",
      sessionEnv: null,
    });

    await useSessionStore.getState().validateSessionEnvironment();

    const state = useSessionStore.getState();
    expect(state.wallet).not.toBeNull();
    expect(state.sessionEnv).toEqual(env());
  });
});
