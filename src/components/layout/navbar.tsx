"use client";

import { usePathname } from "next/navigation";
import { Search } from "lucide-react";
import { NAV_BY_ROLE, isActive } from "@/lib/nav";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import { Badge } from "@/components/ui/badge";
import { MobileNav } from "@/components/layout/mobile-nav";
import { NotificationsDropdown } from "@/components/layout/notifications-dropdown";
import { RoleSwitcher } from "@/components/layout/role-switcher";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { WalletButton } from "@/components/layout/wallet-button";

export function Navbar() {
  const pathname = usePathname();
  const { role } = useSessionStore();
  const { setCommandOpen } = useUIStore();

  const current = NAV_BY_ROLE[role].find((item) => isActive(pathname, item));

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-border glass-strong px-4 sm:px-6">
      <MobileNav />
      <div className="hidden min-w-0 flex-1 items-center gap-2 sm:flex">
        <p className="truncate text-sm text-muted-foreground">
          <span className="text-foreground">{current?.label ?? "Overview"}</span>
          {current?.description ? ` · ${current.description}` : ""}
        </p>
      </div>

      <button
        type="button"
        onClick={() => setCommandOpen(true)}
        className="flex h-9 flex-1 items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 text-sm text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground sm:max-w-[240px] sm:flex-none"
        aria-label="Open command palette"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1 text-left">Search…</span>
        <kbd className="hidden rounded border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] sm:inline">
          ⌘K
        </kbd>
      </button>

      <div className="flex items-center gap-1.5">
        <Badge variant="warning" className="hidden px-2 py-0.5 text-[10px] sm:inline-flex">
          Demo mode
        </Badge>
        <RoleSwitcher compact />
        <ThemeToggle />
        <NotificationsDropdown />
        <WalletButton />
      </div>
    </header>
  );
}
