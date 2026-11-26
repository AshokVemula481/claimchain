"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, FileStack, Search } from "lucide-react";
import type { Claim, ClaimStatus, PolicyType } from "@/types";
import { CLAIM_STATUS_CONFIG } from "@/lib/constants";
import { formatCurrency, formatDate } from "@/lib/format";
import { ClaimStatusBadge } from "@/components/common/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { TableSkeleton } from "@/components/common/skeletons";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS: { value: ClaimStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  ...(Object.keys(CLAIM_STATUS_CONFIG) as ClaimStatus[]).map((status) => ({
    value: status,
    label: CLAIM_STATUS_CONFIG[status].label,
  })),
];

const TYPE_OPTIONS: { value: PolicyType | "all"; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "health", label: "Health" },
  { value: "vehicle", label: "Vehicle" },
  { value: "life", label: "Life" },
  { value: "property", label: "Property" },
];

export function ClaimTable({
  claims,
  loading,
  error,
  onRetry,
  hrefBase,
  showCustomer = false,
  emptyTitle = "No claims found",
  emptyDescription = "Claims you submit will appear here with their on-chain status.",
  emptyAction,
  className,
}: {
  claims: Claim[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  hrefBase: string;
  showCustomer?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: { label: string; href: string };
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<ClaimStatus | "all">("all");
  const [type, setType] = useState<PolicyType | "all">("all");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return claims.filter((claim) => {
      if (status !== "all" && claim.status !== status) return false;
      if (type !== "all" && claim.policyType !== type) return false;
      if (!term) return true;
      return (
        claim.claimNumber.toLowerCase().includes(term) ||
        claim.customerName.toLowerCase().includes(term) ||
        claim.description.toLowerCase().includes(term) ||
        claim.policyNumber.toLowerCase().includes(term)
      );
    });
  }, [claims, search, status, type]);

  if (loading) return <TableSkeleton />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by claim number, policy or description…"
            className="pl-9"
            aria-label="Search claims"
          />
        </div>
        <div className="flex gap-3">
          <Select value={status} onValueChange={(v) => setStatus(v as ClaimStatus | "all")}>
            <SelectTrigger className="w-full sm:w-[170px]" aria-label="Filter by status">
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
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FileStack}
          title={search || status !== "all" || type !== "all" ? "No matching claims" : emptyTitle}
          description={
            search || status !== "all" || type !== "all"
              ? "Try adjusting your search or filters."
              : emptyDescription
          }
          action={emptyAction}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Claim</TableHead>
                {showCustomer && <TableHead>Customer</TableHead>}
                <TableHead className="hidden md:table-cell">Type</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Submitted</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((claim) => (
                <TableRow key={claim.id} className="group">
                  <TableCell>
                    <Link href={`${hrefBase}/${claim.id}`} className="block">
                      <span className="font-mono text-xs text-muted-foreground">
                        {claim.claimNumber}
                      </span>
                      <span className="block max-w-[260px] truncate text-sm font-medium text-foreground">
                        {claim.description}
                      </span>
                    </Link>
                  </TableCell>
                  {showCustomer && (
                    <TableCell>
                      <span className="text-sm text-foreground">{claim.customerName}</span>
                    </TableCell>
                  )}
                  <TableCell className="hidden md:table-cell">
                    <span className="text-sm capitalize text-muted-foreground">
                      {claim.policyType}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="font-medium text-foreground">
                      {formatCurrency(claim.amount, claim.currency)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <ClaimStatusBadge status={claim.status} />
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {formatDate(claim.submittedAt)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Link
                      href={`${hrefBase}/${claim.id}`}
                      aria-label={`View claim ${claim.claimNumber}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors group-hover:bg-secondary group-hover:text-foreground"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
