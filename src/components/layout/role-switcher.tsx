"use client";

import { useRouter } from "next/navigation";
import { Check, ChevronsUpDown, UserCog } from "lucide-react";
import { toast } from "sonner";
import type { Role } from "@/types";
import { ROLE_CONFIG } from "@/lib/constants";
import { useSessionStore } from "@/store/session";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const ROLES: Role[] = ["customer", "verifier", "insurer", "admin"];

export function RoleSwitcher({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const { role, switchRole } = useSessionStore();

  const onSelect = async (next: Role) => {
    if (next === role) {
      router.push(ROLE_CONFIG[next].home);
      return;
    }
    try {
      const applied = await switchRole(next);
      toast.success(`Switched to ${ROLE_CONFIG[applied].label}`, {
        description: ROLE_CONFIG[applied].description,
      });
      router.push(ROLE_CONFIG[applied].home);
    } catch (error) {
      toast.error("Could not switch role", {
        description: error instanceof Error ? error.message : "Run npm run chain:up and try again.",
      });
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <UserCog className="h-4 w-4 text-primary" />
          <span className={cn(compact && "hidden md:inline")}>Demo role</span>
          <span className="font-medium text-foreground">{ROLE_CONFIG[role].short}</span>
          <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72">
        <DropdownMenuLabel>Switch demo role</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ROLES.map((item) => (
          <DropdownMenuItem
            key={item}
            onClick={() => onSelect(item)}
            className="items-start gap-3 py-2.5"
          >
            <span
              className={cn(
                "mt-0.5 flex h-6 w-6 items-center justify-center rounded-md border",
                role === item ? "border-primary bg-primary/15 text-primary" : "border-border",
              )}
            >
              {role === item && <Check className="h-3.5 w-3.5" />}
            </span>
            <span className="flex-1">
              <span className="block text-sm font-medium text-foreground">
                {ROLE_CONFIG[item].label}
              </span>
              <span className="block text-xs text-muted-foreground">
                {ROLE_CONFIG[item].description}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
