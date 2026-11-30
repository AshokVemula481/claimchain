"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { PlatformSettings } from "@/types";
import { DEFAULT_VERIFIER_CONFIDENCE, FRAUD_THRESHOLDS } from "@/lib/constants";

export const DEFAULT_SETTINGS: PlatformSettings = {
  fraudHighThreshold: FRAUD_THRESHOLDS.high,
  fraudMediumThreshold: FRAUD_THRESHOLDS.medium,
  defaultVerifierConfidence: DEFAULT_VERIFIER_CONFIDENCE,
  autoNotifyCustomers: true,
  publicAnalytics: false,
  strictDocumentVerification: true,
};

interface UIState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  commandOpen: boolean;
  connectModalOpen: boolean;
  settings: PlatformSettings;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  setConnectModalOpen: (open: boolean) => void;
  toggleCommand: () => void;
  saveSettings: (settings: PlatformSettings) => void;
  resetSettings: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      commandOpen: false,
      connectModalOpen: false,
      settings: DEFAULT_SETTINGS,
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      setConnectModalOpen: (connectModalOpen) => set({ connectModalOpen }),
      toggleCommand: () => set((state) => ({ commandOpen: !state.commandOpen })),
      saveSettings: (settings) => set({ settings }),
      resetSettings: () => set({ settings: DEFAULT_SETTINGS }),
    }),
    {
      name: "claimchain-settings",
      partialize: (state) => ({ settings: state.settings }),
      merge: (persisted, current) => {
        const stored = persisted as Partial<UIState> | undefined;
        return {
          ...current,
          ...stored,
          settings: { ...DEFAULT_SETTINGS, ...(stored?.settings ?? {}) },
        };
      },
    },
  ),
);
