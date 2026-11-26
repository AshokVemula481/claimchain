"use client";

import { useMemo, useState } from "react";
import { MoreHorizontal, Search, Users } from "lucide-react";
import type { Role, User } from "@/types";
import { ROLE_CONFIG } from "@/lib/constants";
import { formatRelativeTime, truncateHash } from "@/lib/format";
import { RoleBadge, UserAvatar } from "@/components/common/role-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { TableSkeleton } from "@/components/common/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const ROLES = Object.keys(ROLE_CONFIG) as Role[];

export function UserTable({
  users,
  loading,
  error,
  onRetry,
  onRoleChange,
  onStatusToggle,
  className,
}: {
  users: User[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onRoleChange?: (user: User, role: Role) => void;
  onStatusToggle?: (user: User) => void;
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [status, setStatus] = useState<User["status"] | "all">("all");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return users.filter((user) => {
      if (role !== "all" && user.role !== role) return false;
      if (status !== "all" && user.status !== status) return false;
      if (!term) return true;
      return (
        user.name.toLowerCase().includes(term) ||
        user.email.toLowerCase().includes(term) ||
        (user.organization ?? "").toLowerCase().includes(term) ||
        user.walletAddress.toLowerCase().includes(term)
      );
    });
  }, [users, search, role, status]);

  if (loading) return <TableSkeleton cols={6} />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, organisation or wallet…"
            className="pl-9"
            aria-label="Search users"
          />
        </div>
        <div className="flex gap-3">
          <Select value={role} onValueChange={(v) => setRole(v as Role | "all")}>
            <SelectTrigger className="w-full sm:w-[160px]" aria-label="Filter by role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {ROLES.map((r) => (
                <SelectItem key={r} value={r}>
                  {ROLE_CONFIG[r].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={(v) => setStatus(v as User["status"] | "all")}>
            <SelectTrigger className="w-full sm:w-[140px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="suspended">Suspended</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching users"
          description="Try adjusting your search or filters."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>User</TableHead>
                <TableHead>Role</TableHead>
                <TableHead className="hidden lg:table-cell">Organisation</TableHead>
                <TableHead className="hidden md:table-cell">Wallet</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden xl:table-cell">Last active</TableHead>
                {(onRoleChange || onStatusToggle) && <TableHead className="w-12" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <UserAvatar name={user.name} accent={user.avatarAccent} className="h-9 w-9" />
                      <div className="min-w-0">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {user.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {user.email}
                        </span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <RoleBadge role={user.role} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {user.organization ?? "—"}
                    </span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span className="font-mono text-xs text-muted-foreground">
                      {truncateHash(user.walletAddress, 8, 6)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={user.status === "active" ? "success" : "danger"}>
                      {user.status === "active" ? "Active" : "Suspended"}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {formatRelativeTime(user.lastActiveAt)}
                    </span>
                  </TableCell>
                  {(onRoleChange || onStatusToggle) && (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={`Manage ${user.name}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {onRoleChange && (
                            <>
                              <DropdownMenuLabel>Change role</DropdownMenuLabel>
                              {ROLES.map((r) => (
                                <DropdownMenuItem
                                  key={r}
                                  disabled={user.role === r}
                                  onClick={() => onRoleChange(user, r)}
                                >
                                  {ROLE_CONFIG[r].label}
                                </DropdownMenuItem>
                              ))}
                              <DropdownMenuSeparator />
                            </>
                          )}
                          {onStatusToggle && (
                            <DropdownMenuItem onClick={() => onStatusToggle(user)}>
                              {user.status === "active" ? "Suspend account" : "Reactivate account"}
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
