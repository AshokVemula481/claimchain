"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Check, Loader2, ReceiptText, Search } from "lucide-react";
import type { Payout, PayoutStatus } from "@/types";
import { formatCurrency, formatDate, formatDateTime, truncateHash } from "@/lib/format";
import { CopyButton } from "@/components/common/copy-button";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

const PAYOUT_STATUS_META: Record<
  PayoutStatus,
  { label: string; variant: "neutral" | "info" | "warning" | "success" | "danger" }
> = {
  pending: { label: "Pending", variant: "warning" },
  processing: { label: "Processing", variant: "info" },
  paid: { label: "Paid", variant: "success" },
  failed: { label: "Failed", variant: "danger" },
};

const STATUS_OPTIONS: { value: PayoutStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
];

export function PayoutTable({
  payouts,
  loading,
  error,
  onRetry,
  onAdvance,
  advancingId,
  className,
}: {
  payouts: Payout[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onAdvance?: (payout: Payout) => void;
  advancingId?: string | null;
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<PayoutStatus | "all">("all");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return payouts.filter((payout) => {
      if (status !== "all" && payout.status !== status) return false;
      if (!term) return true;
      return (
        payout.claimNumber.toLowerCase().includes(term) ||
        payout.customerName.toLowerCase().includes(term)
      );
    });
  }, [payouts, search, status]);

  if (loading) return <TableSkeleton cols={6} />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by claim number or customer…"
            className="pl-9"
            aria-label="Search payouts"
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as PayoutStatus | "all")}>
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
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ReceiptText}
          title={search || status !== "all" ? "No matching payouts" : "No payouts yet"}
          description={
            search || status !== "all"
              ? "Try adjusting your search or filter."
              : "Settlements appear here once claims are approved."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Claim</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead className="hidden md:table-cell">Method</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Created</TableHead>
                <TableHead className="w-28" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((payout) => {
                const meta = PAYOUT_STATUS_META[payout.status];
                return (
                  <TableRow key={payout.id}>
                    <TableCell>
                      <span className="font-mono text-xs text-muted-foreground">
                        {payout.claimNumber}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                        tx {truncateHash(payout.txHash, 6, 4)}
                        <CopyButton value={payout.txHash} label="Copy tx hash" />
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="text-sm text-foreground">{payout.customerName}</span>
                    </TableCell>
                    <TableCell>
                      <span className="font-medium text-foreground">
                        {formatCurrency(payout.amount, payout.currency)}
                      </span>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="text-sm capitalize text-muted-foreground">
                        {payout.method.replace("_", " ")}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <span className="text-sm text-muted-foreground">
                        {payout.paidAt
                          ? formatDateTime(payout.paidAt)
                          : formatDate(payout.createdAt)}
                      </span>
                    </TableCell>
                    <TableCell>
                      {onAdvance && payout.status !== "paid" && payout.status !== "failed" && (
                        <Button
                          size="sm"
                          variant={payout.status === "pending" ? "outline" : "success"}
                          onClick={() => onAdvance(payout)}
                          disabled={advancingId === payout.id}
                        >
                          {advancingId === payout.id ? (
                            <Loader2 className="animate-spin" />
                          ) : payout.status === "pending" ? (
                            <ArrowRight />
                          ) : (
                            <Check />
                          )}
                          {payout.status === "pending" ? "Process" : "Mark paid"}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
