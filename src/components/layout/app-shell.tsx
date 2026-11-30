"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useSessionStore } from "@/store/session";
import { Sidebar } from "@/components/layout/sidebar";
import { Navbar } from "@/components/layout/navbar";
import { CommandPalette } from "@/components/layout/command-palette";
import { ROLE_CONFIG } from "@/lib/constants";
import type { Role } from "@/types";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, wallet, role, hasHydrated, loadUserForRole, isConnecting } = useSessionStore();
  const requiredRole = pathname.split("/")[1] as Role;
  const isRoleRoute = Object.prototype.hasOwnProperty.call(ROLE_CONFIG, requiredRole);

  useEffect(() => {
    if (!hasHydrated) return;
    if (!user) {
      if (wallet && !isConnecting) {
        void loadUserForRole(role);
      } else {
        router.replace("/connect");
      }
      return;
    }
    if (isRoleRoute && role !== requiredRole) {
      router.replace(ROLE_CONFIG[role].home);
    }
  }, [
    hasHydrated,
    user,
    wallet,
    role,
    requiredRole,
    isRoleRoute,
    isConnecting,
    loadUserForRole,
    router,
  ]);

  if (!hasHydrated) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading session" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2
          className="h-6 w-6 animate-spin text-primary"
          aria-label="Redirecting to connect"
        />
      </div>
    );
  }

  if (isRoleRoute && role !== requiredRole) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2
          className="h-6 w-6 animate-spin text-primary"
          aria-label="Redirecting to your dashboard"
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh bg-background">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar />
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </main>
      </div>
      <CommandPalette />
    </div>
  );
}
