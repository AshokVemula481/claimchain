"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Role, User, Wallet, WalletProvider } from "@/types";
import { userService, walletService } from "@/services";
import { ROLE_CONFIG } from "@/lib/constants";

interface SessionState {
  wallet: Wallet | null;
  role: Role;
  user: User | null;
  isConnecting: boolean;
  hasHydrated: boolean;
  connect: (provider: WalletProvider) => Promise<Wallet>;
  disconnect: () => void;
  setRole: (role: Role) => Promise<void>;
  loadUserForRole: (role: Role) => Promise<void>;
  setHasHydrated: (value: boolean) => void;
}

const roleForUser = (user: User | null, fallback: Role): Role => (user ? user.role : fallback);

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      wallet: null,
      role: "customer",
      user: null,
      isConnecting: false,
      hasHydrated: false,

      async connect(provider) {
        set({ isConnecting: true });
        try {
          const wallet = await walletService.connect(provider);
          set({ wallet });
          await get().loadUserForRole(get().role);
          return wallet;
        } finally {
          set({ isConnecting: false });
        }
      },

      disconnect() {
        set({ wallet: null, user: null, role: "customer", isConnecting: false });
        // TODO(web3): call walletService.disconnect() / connector.disconnect().
      },

      async setRole(role) {
        set({ role });
        await get().loadUserForRole(role);
      },

      async loadUserForRole(role) {
        try {
          const user = await userService.representative(role);
          set({ user, role: roleForUser(user, role) });
        } catch {
          set({ user: null });
        }
      },

      setHasHydrated(value) {
        set({ hasHydrated: value });
      },
    }),
    {
      name: "claimchain-session",
      partialize: (state) => ({ wallet: state.wallet, role: state.role, user: state.user }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);

export function roleHome(role: Role): string {
  return ROLE_CONFIG[role].home;
}
