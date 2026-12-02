"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, FileStack, Moon, Search, Sun, Wallet, WalletCards } from "lucide-react";
import { useTheme } from "next-themes";
import type { Claim, Policy } from "@/types";
import { claimService, policyService } from "@/services";
import { NAV_BY_ROLE } from "@/lib/nav";
import { ROLE_CONFIG } from "@/lib/constants";
import { formatCurrency } from "@/lib/format";
import { useSessionStore } from "@/store/session";
import { useUIStore } from "@/store/ui";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";

const ROLES = ["customer", "verifier", "insurer", "admin"] as const;

export function CommandPalette() {
  const router = useRouter();
  const { commandOpen, setCommandOpen, toggleCommand } = useUIStore();
  const { role, switchRole } = useSessionStore();
  const { setTheme, resolvedTheme } = useTheme();
  const [claims, setClaims] = useState<Claim[]>([]);
  const [policies, setPolicies] = useState<Policy[]>([]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        toggleCommand();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [toggleCommand]);

  useEffect(() => {
    if (!commandOpen) return;
    claimService.list({ sort: "recent" }).then((data) => setClaims(data.slice(0, 8)));
    policyService.list().then((data) => setPolicies(data.slice(0, 6)));
  }, [commandOpen]);

  const run = (action: () => void) => {
    setCommandOpen(false);
    action();
  };

  return (
    <CommandDialog open={commandOpen} onOpenChange={setCommandOpen}>
      <CommandInput placeholder="Search claims, policies, pages..." />
      <CommandList>
        <CommandEmpty>
          <div className="flex flex-col items-center gap-1.5">
            <Search className="h-5 w-5 text-muted-foreground" />
            <span>No results found.</span>
          </div>
        </CommandEmpty>

        <CommandGroup heading="Navigation">
          {NAV_BY_ROLE[role].map((item) => (
            <CommandItem
              key={item.href}
              value={`nav ${item.label} ${item.description ?? ""}`}
              onSelect={() => run(() => router.push(item.href))}
            >
              <item.icon />
              <span>{item.label}</span>
              <span className="ml-auto text-xs text-muted-foreground">{item.description}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        {claims.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Claims">
              {claims.map((claim) => (
                <CommandItem
                  key={claim.id}
                  value={`claim ${claim.claimNumber} ${claim.customerName} ${claim.description}`}
                  onSelect={() =>
                    run(() =>
                      router.push(
                        role === "insurer"
                          ? `/insurer/claims/${claim.id}`
                          : role === "verifier"
                            ? `/verifier/claims/${claim.id}`
                            : `/customer/claims/${claim.id}`,
                      ),
                    )
                  }
                >
                  <FileStack />
                  <span className="font-mono text-xs">{claim.claimNumber}</span>
                  <span className="truncate text-muted-foreground">{claim.customerName}</span>
                  <span className="ml-auto text-xs font-medium">
                    {formatCurrency(claim.amount)}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {policies.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Policies">
              {policies.map((policy) => (
                <CommandItem
                  key={policy.id}
                  value={`policy ${policy.policyNumber} ${policy.customerName} ${policy.assetDescription}`}
                  onSelect={() =>
                    run(() =>
                      router.push(
                        role === "insurer"
                          ? `/insurer/policies`
                          : `/customer/policies/${policy.id}`,
                      ),
                    )
                  }
                >
                  <WalletCards />
                  <span className="font-mono text-xs">{policy.policyNumber}</span>
                  <span className="truncate text-muted-foreground">{policy.customerName}</span>
                  <span className="ml-auto text-xs">
                    {formatCurrency(policy.coverageAmount, "USD", { compact: true })}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem
            value="action connect wallet"
            onSelect={() => run(() => useUIStore.getState().setConnectModalOpen(true))}
          >
            <Wallet />
            Connect wallet
          </CommandItem>
          <CommandItem
            value="action toggle theme dark light"
            onSelect={() => run(() => setTheme(resolvedTheme === "dark" ? "light" : "dark"))}
          >
            {resolvedTheme === "dark" ? <Sun /> : <Moon />}
            Toggle appearance
          </CommandItem>
          {ROLES.filter((r) => r !== role).map((r) => (
            <CommandItem
              key={r}
              value={`action switch role ${ROLE_CONFIG[r].label}`}
              onSelect={() =>
                run(async () => {
                  const applied = await switchRole(r);
                  router.push(ROLE_CONFIG[applied].home);
                })
              }
            >
              <ArrowRight />
              Switch to {ROLE_CONFIG[r].label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
