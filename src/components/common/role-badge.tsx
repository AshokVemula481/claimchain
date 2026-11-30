import { BadgeCheck, Building2, Landmark, ShieldQuestion, User2, Wrench } from "lucide-react";
import type { Role } from "@/types";
import { ROLE_CONFIG } from "@/lib/constants";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

const ROLE_ICONS: Record<Role, React.ComponentType<{ className?: string }>> = {
  customer: User2,
  verifier: Wrench,
  insurer: Landmark,
  admin: ShieldQuestion,
};

const ROLE_TONE: Record<Role, string> = {
  customer: "bg-info/12 text-info border-info/25",
  verifier: "bg-warning/12 text-warning border-warning/25",
  insurer: "bg-primary/12 text-primary border-primary/25",
  admin: "bg-success/12 text-success border-success/25",
};

export function RoleBadge({ role, className }: { role: Role; className?: string }) {
  const Icon = ROLE_ICONS[role];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        ROLE_TONE[role],
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {ROLE_CONFIG[role].label}
    </span>
  );
}

export function UserAvatar({
  name,
  accent,
  className,
}: {
  name: string;
  accent?: string;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      <AvatarFallback
        style={accent ? { backgroundColor: `${accent}22`, color: accent } : undefined}
        className={cn(!accent && "bg-primary/12 text-primary")}
      >
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export function OrganizationTag({ name }: { name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
      <Building2 className="h-3.5 w-3.5" />
      {name}
    </span>
  );
}

export { BadgeCheck };
