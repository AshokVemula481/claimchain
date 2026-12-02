"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DataSource } from "@/lib/chain/config";
import { getChainId, getDataSource, isChainMode } from "@/lib/chain/config";
import { isDevWalletAvailable } from "@/lib/chain/devAccounts";
import type { Role, User, Wallet } from "@/types";
import { userService, walletService } from "@/services";
import { ROLE_CONFIG, APP_CONFIG } from "@/lib/constants";
import type { ConnectWalletArg } from "@/services/walletService";

export interface SessionEnvironment {
  dataSource: DataSource;
  chainId: number;
  deploymentId: string | null;
}

interface SessionState {
  wallet: Wallet | null;
  role: Role;
  user: User | null;
  isConnecting: boolean;
  hasHydrated: boolean;
  sessionEnv: SessionEnvironment | null;
  connect: (input: ConnectWalletArg) => Promise<Wallet>;
  disconnect: () => void;
  setRole: (role: Role) => Promise<void>;
  switchRole: (role: Role) => Promise<Role>;
  loadUserForRole: (role: Role) => Promise<void>;
  refreshBalance: () => Promise<void>;
  validateSessionEnvironment: () => Promise<void>;
  setHasHydrated: (value: boolean) => void;
}

const roleForUser = (user: User | null, fallback: Role): Role => (user ? user.role : fallback);

export function currentSessionEnvironment(deploymentId: string | null = null): SessionEnvironment {
  return {
    dataSource: getDataSource(),
    chainId: getChainId(),
    deploymentId,
  };
}

/**
 * A persisted session is only valid for the data source + deployment that
 * created it. Mock sessions must not leak into chain mode (or vice versa).
 */
export function sessionMatchesEnvironment(
  stored: SessionEnvironment | null,
  current: SessionEnvironment,
): boolean {
  if (!stored) return true;
  if (stored.dataSource !== current.dataSource) return false;
  if (stored.chainId !== current.chainId) return false;
  if (
    current.dataSource === "chain" &&
    stored.deploymentId &&
    current.deploymentId &&
    stored.deploymentId !== current.deploymentId
  ) {
    return false;
  }
  return true;
}

/**
 * Legacy persisted sessions had no environment stamp. Infer compatibility from
 * the wallet provider: only dev wallets are valid in chain mode, and only
 * browser-wallet simulations are valid in mock mode.
 */
export function walletProviderIsCompatible(wallet: Wallet | null): boolean {
  if (!wallet) return true;
  if (wallet.provider === "dev") return isDevWalletAvailable();
  return !isChainMode();
}

async function resolveDeploymentId(): Promise<string | null> {
  if (!isChainMode()) return null;
  try {
    const [{ getProvider }, { getDeploymentId }] = await Promise.all([
      import("@/lib/chain/provider"),
      import("@/lib/chain/metadataStore"),
    ]);
    return await getDeploymentId(getProvider());
  } catch {
    return null;
  }
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      wallet: null,
      role: "customer",
      user: null,
      isConnecting: false,
      hasHydrated: false,
      sessionEnv: null,

      async connect(input) {
        set({ isConnecting: true });
        try {
          const wallet = await walletService.connect(input);
          const nextRole = wallet.provider === "dev" ? (wallet.role ?? "customer") : get().role;
          set({ wallet, role: nextRole });
          await get().loadUserForRole(nextRole);

          const deploymentId = await resolveDeploymentId();
          set({ sessionEnv: currentSessionEnvironment(deploymentId) });
          return wallet;
        } finally {
          set({ isConnecting: false });
        }
      },

      disconnect() {
        walletService.disconnect().catch(() => undefined);
        set({
          wallet: null,
          user: null,
          role: "customer",
          isConnecting: false,
          sessionEnv: null,
        });
      },

      async setRole(role) {
        set({ role });
        await get().loadUserForRole(role);
      },

      async switchRole(role) {
        const wallet = get().wallet;
        if (wallet?.provider === "dev") {
          get().disconnect();
          const connected = await get().connect({ provider: "dev", accountId: role });
          return connected.role ?? role;
        }
        await get().setRole(role);
        return get().role;
      },

      async loadUserForRole(role) {
        try {
          const user = await userService.representative(role);
          set({ user, role: roleForUser(user, role) });
        } catch {
          set({ user: null });
        }
      },

      async refreshBalance() {
        const wallet = get().wallet;
        if (!wallet) return;
        try {
          const balanceEth = await walletService.refreshBalance(wallet.address);
          const current = get().wallet;
          if (current && current.address === wallet.address) {
            set({ wallet: { ...current, balanceEth } });
          }
        } catch {
          // Keep the last known balance when the node is unreachable.
        }
      },

      async validateSessionEnvironment() {
        const state = get();
        if (!state.wallet) {
          if (state.sessionEnv) set({ sessionEnv: null });
          return;
        }

        const current = currentSessionEnvironment(await resolveDeploymentId());
        if (
          !sessionMatchesEnvironment(state.sessionEnv, current) ||
          !walletProviderIsCompatible(state.wallet)
        ) {
          walletService.disconnect().catch(() => undefined);
          set({
            wallet: null,
            user: null,
            role: "customer",
            isConnecting: false,
            sessionEnv: null,
          });
          return;
        }

        if (!state.sessionEnv) set({ sessionEnv: current });
        if (state.wallet.provider === "dev") {
          walletService.restoreDevSigner(state.wallet.accountId);
        }
      },

      setHasHydrated(value) {
        set({ hasHydrated: value });
      },
    }),
    {
      name: "claimchain-session",
      // Persist identifiers only: address / account id / provider label. The
      // private key and signer live in memory and are recreated on load.
      partialize: (state) =>
        ({
          wallet: state.wallet
            ? {
                address: state.wallet.address,
                accountId: state.wallet.accountId,
                provider: state.wallet.provider,
              }
            : null,
          role: state.role,
          user: state.user,
          sessionEnv: state.sessionEnv,
        }) as unknown as SessionState,
      merge: (persisted, current) => {
        const stored = (persisted ?? {}) as Partial<SessionState>;
        const storedWallet = stored.wallet as Partial<Wallet> | null | undefined;
        const wallet =
          storedWallet?.address && storedWallet.provider
            ? ({
                address: storedWallet.address,
                accountId: storedWallet.accountId,
                provider: storedWallet.provider,
                role: storedWallet.role,
                chainId: getChainId(),
                network: storedWallet.provider === "dev" ? "Hardhat Local" : APP_CONFIG.chainName,
                balanceEth: storedWallet.balanceEth ?? 0,
                connectedAt: storedWallet.connectedAt ?? new Date().toISOString(),
              } satisfies Wallet)
            : null;
        return { ...current, ...stored, wallet };
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
        void state?.validateSessionEnvironment();
      },
    },
  ),
);

export function roleHome(role: Role): string {
  return ROLE_CONFIG[role].home;
}
