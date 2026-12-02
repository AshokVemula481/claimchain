"use client";

import { useMemo, useState } from "react";
import { MoreHorizontal, Search, WalletCards } from "lucide-react";
import type { Policy, PolicyStatus, PolicyType } from "@/types";
import { POLICY_STATUS_CONFIG, POLICY_TYPE_CONFIG } from "@/lib/constants";
import { isChainMode } from "@/lib/chain/config";
import { availablePolicyStatusActions } from "@/lib/chain/policyWriteRules";
import { formatCurrency, formatDate } from "@/lib/format";
import { PolicyStatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { TableSkeleton } from "@/components/common/skeletons";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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

const TYPE_OPTIONS: { value: PolicyType | "all"; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "health", label: "Health" },
  { value: "vehicle", label: "Vehicle" },
  { value: "life", label: "Life" },
  { value: "property", label: "Property" },
];

const STATUS_OPTIONS: { value: PolicyStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  ...(Object.keys(POLICY_STATUS_CONFIG) as PolicyStatus[]).map((status) => ({
    value: status,
    label: POLICY_STATUS_CONFIG[status].label,
  })),
];

const STATUS_ACTIONS: PolicyStatus[] = ["active", "pending", "expired", "lapsed"];

function statusActionsFor(policy: Policy): PolicyStatus[] {
  if (isChainMode()) {
    return availablePolicyStatusActions(policy.status, policy.endDate);
  }
  return STATUS_ACTIONS;
}

export function PolicyTable({
  policies,
  loading,
  error,
  onRetry,
  onStatusChange,
  showCustomer = true,
  className,
}: {
  policies: Policy[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onStatusChange?: (policy: Policy, status: PolicyStatus) => void;
  showCustomer?: boolean;
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState<PolicyType | "all">("all");
  const [status, setStatus] = useState<PolicyStatus | "all">("all");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return policies.filter((policy) => {
      if (type !== "all" && policy.type !== type) return false;
      if (status !== "all" && policy.status !== status) return false;
      if (!term) return true;
      return (
        policy.policyNumber.toLowerCase().includes(term) ||
        policy.customerName.toLowerCase().includes(term) ||
        policy.assetDescription.toLowerCase().includes(term)
      );
    });
  }, [policies, search, type, status]);

  if (loading) return <TableSkeleton />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by policy number, customer or asset…"
            className="pl-9"
            aria-label="Search policies"
          />
        </div>
        <div className="flex gap-3">
          <Select value={type} onValueChange={(v) => setType(v as PolicyType | "all")}>
            <SelectTrigger className="w-full sm:w-[150px]" aria-label="Filter by type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={status} onValueChange={(v) => setStatus(v as PolicyStatus | "all")}>
            <SelectTrigger className="w-full sm:w-[150px]" aria-label="Filter by status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={WalletCards}
          title={
            search || type !== "all" || status !== "all"
              ? "No matching policies"
              : "No policies yet"
          }
          description={
            search || type !== "all" || status !== "all"
              ? "Try adjusting your search or filters."
              : "Issued policies will appear here."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Policy</TableHead>
                {showCustomer && <TableHead>Customer</TableHead>}
                <TableHead className="hidden md:table-cell">Type</TableHead>
                <TableHead>Coverage</TableHead>
                <TableHead className="hidden lg:table-cell">Term</TableHead>
                <TableHead>Status</TableHead>
                {onStatusChange && <TableHead className="w-12" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((policy) => (
                <TableRow key={policy.id}>
                  <TableCell>
                    <span className="font-mono text-xs text-muted-foreground">
                      {policy.policyNumber}
                    </span>
                    <span className="block max-w-[220px] truncate text-sm font-medium text-foreground">
                      {policy.assetDescription}
                    </span>
                  </TableCell>
                  {showCustomer && (
                    <TableCell>
                      <span className="text-sm text-foreground">{policy.customerName}</span>
                    </TableCell>
                  )}
                  <TableCell className="hidden md:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {POLICY_TYPE_CONFIG[policy.type].short}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="font-medium text-foreground">
                      {formatCurrency(policy.coverageAmount, policy.currency, { compact: true })}
                    </span>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {formatDate(policy.startDate, "short")} —{" "}
                      {formatDate(policy.endDate, "short")}
                    </span>
                  </TableCell>
                  <TableCell>
                    <PolicyStatusBadge status={policy.status} />
                  </TableCell>
                  {onStatusChange && statusActionsFor(policy).length > 0 && (
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Manage policy ${policy.policyNumber}`}
                          >
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuLabel>Set status</DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          {statusActionsFor(policy).map((next) => (
                            <DropdownMenuItem
                              key={next}
                              disabled={policy.status === next}
                              onClick={() => onStatusChange(policy, next)}
                            >
                              {POLICY_STATUS_CONFIG[next].label}
                            </DropdownMenuItem>
                          ))}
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
