"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { ChevronsLeft, LogOut, PanelLeft } from "lucide-react";
import { toast } from "sonner";
import { NAV_BY_ROLE, isActive } from "@/lib/nav";
import { truncateAddress } from "@/lib/format";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import { Logo } from "@/components/layout/logo";
import { RoleBadge, UserAvatar } from "@/components/common/role-badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function Sidebar() {
  const pathname = usePathname();
  const { role, user, wallet, disconnect } = useSessionStore();
  const { sidebarCollapsed, toggleSidebar } = useUIStore();
  const items = NAV_BY_ROLE[role];

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-300 lg:flex",
        sidebarCollapsed ? "w-[84px]" : "w-[268px]",
      )}
    >
      <div
        className={cn(
          "flex h-16 items-center border-b border-sidebar-border px-5",
          sidebarCollapsed && "justify-center px-0",
        )}
      >
        <Logo showWordmark={!sidebarCollapsed} href={`/${role}/dashboard`} />
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label={`${role} navigation`}>
        {items.map((item) => {
          const active = isActive(pathname, item);
          const link = (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "text-foreground"
                  : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
                sidebarCollapsed && "justify-center px-0",
              )}
              aria-current={active ? "page" : undefined}
            >
              {active && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute inset-0 rounded-xl border border-primary/25 bg-primary/10"
                  transition={{ type: "spring", stiffness: 380, damping: 32 }}
                />
              )}
              <item.icon
                className={cn("relative h-[18px] w-[18px] shrink-0", active && "text-primary")}
              />
              {!sidebarCollapsed && <span className="relative">{item.label}</span>}
            </Link>
          );

          return sidebarCollapsed ? (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          ) : (
            link
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-sidebar-border p-3">
        {!sidebarCollapsed && user && (
          <div className="flex items-center gap-3 rounded-xl bg-secondary/40 p-2.5">
            <UserAvatar name={user.name} accent={user.avatarAccent} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {wallet ? truncateAddress(wallet.address, 6, 4) : user.email}
              </p>
            </div>
          </div>
        )}

        {!sidebarCollapsed && <RoleBadge role={role} className="w-full justify-center" />}

        <div className={cn("flex gap-1", sidebarCollapsed && "flex-col")}>
          <Button
            variant="ghost"
            size="sm"
            className="flex-1 justify-center text-muted-foreground"
            onClick={() => {
              disconnect();
              toast.message("Wallet disconnected");
            }}
            aria-label="Disconnect wallet"
          >
            <LogOut className="h-4 w-4" />
            {!sidebarCollapsed && "Disconnect"}
          </Button>
          <Button
            variant="ghost"
            size={sidebarCollapsed ? "icon-sm" : "sm"}
            onClick={toggleSidebar}
            className="text-muted-foreground"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {sidebarCollapsed ? (
              <PanelLeft className="h-4 w-4" />
            ) : (
              <ChevronsLeft className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </aside>
  );
}
