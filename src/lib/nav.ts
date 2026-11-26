import type { LucideIcon } from "lucide-react";
import {
  Blocks,
  FilePlus2,
  FileStack,
  Gauge,
  LayoutDashboard,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import type { Role } from "@/types";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  description?: string;
  match?: string[];
}

export const NAV_BY_ROLE: Record<Role, NavItem[]> = {
  customer: [
    {
      label: "Dashboard",
      href: "/customer/dashboard",
      icon: LayoutDashboard,
      description: "Overview of your cover and claims",
    },
    {
      label: "My Policies",
      href: "/customer/policies",
      icon: WalletCards,
      description: "Active and past insurance policies",
      match: ["/customer/policies"],
    },
    {
      label: "Submit Claim",
      href: "/customer/claims/new",
      icon: FilePlus2,
      description: "File a new claim in 4 steps",
    },
    {
      label: "My Claims",
      href: "/customer/claims",
      icon: FileStack,
      description: "Track every claim you've filed",
      match: ["/customer/claims"],
    },
  ],
  verifier: [
    {
      label: "Dashboard",
      href: "/verifier/dashboard",
      icon: LayoutDashboard,
      description: "Your verification workload",
    },
    {
      label: "Verification Queue",
      href: "/verifier/queue",
      icon: ShieldCheck,
      description: "Claims awaiting evidence review",
      match: ["/verifier/claims", "/verifier/queue"],
    },
  ],
  insurer: [
    {
      label: "Dashboard",
      href: "/insurer/dashboard",
      icon: Gauge,
      description: "Approvals, payouts and risk",
    },
    {
      label: "Claim Review",
      href: "/insurer/claims",
      icon: ScrollText,
      description: "Review and decide on claims",
      match: ["/insurer/claims"],
    },
    {
      label: "Policies",
      href: "/insurer/policies",
      icon: WalletCards,
      description: "Issue and manage policies",
    },
    {
      label: "Payouts",
      href: "/insurer/payouts",
      icon: ReceiptText,
      description: "Settlement history and queue",
    },
  ],
  admin: [
    {
      label: "Dashboard",
      href: "/admin/dashboard",
      icon: LayoutDashboard,
      description: "System-wide analytics",
    },
    {
      label: "Users & Roles",
      href: "/admin/users",
      icon: Users,
      description: "Manage accounts and permissions",
    },
    {
      label: "Audit Trail",
      href: "/admin/audit",
      icon: Blocks,
      description: "On-chain event explorer",
    },
    {
      label: "Settings",
      href: "/admin/settings",
      icon: Settings,
      description: "Platform configuration",
    },
  ],
};

export interface NavGroup {
  role: Role;
  items: NavItem[];
}

export function isActive(pathname: string, item: NavItem): boolean {
  const targets = item.match ?? [item.href];
  return targets.some((target) => pathname === target || pathname.startsWith(`${target}/`));
}
