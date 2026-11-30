"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Search, Blocks } from "lucide-react";
import type { AuditEvent } from "@/types";
import { APP_CONFIG } from "@/lib/constants";
import { formatDateTime, formatEth, truncateHash } from "@/lib/format";
import { CopyButton } from "@/components/common/copy-button";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { TableSkeleton } from "@/components/common/skeletons";
import { Badge } from "@/components/ui/badge";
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

const STATUS_VARIANT = {
  confirmed: "success",
  pending: "warning",
  failed: "danger",
} as const;

export function AuditTable({
  events,
  eventNames,
  loading,
  error,
  onRetry,
  className,
}: {
  events: AuditEvent[];
  eventNames: string[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  const [search, setSearch] = useState("");
  const [eventName, setEventName] = useState<string>("all");

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return events.filter((event) => {
      if (eventName !== "all" && event.eventName !== eventName) return false;
      if (!term) return true;
      return (
        event.txHash.toLowerCase().includes(term) ||
        event.eventName.toLowerCase().includes(term) ||
        event.actor.toLowerCase().includes(term) ||
        event.actorName.toLowerCase().includes(term) ||
        String(event.blockNumber).includes(term)
      );
    });
  }, [events, search, eventName]);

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
            placeholder="Search by tx hash, event, actor or block…"
            className="pl-9"
            aria-label="Search events"
          />
        </div>
        <Select value={eventName} onValueChange={setEventName}>
          <SelectTrigger className="w-full sm:w-[200px]" aria-label="Filter by event">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All events</SelectItem>
            {eventNames.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Blocks}
          title="No events found"
          description="Try adjusting your search or event filter."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead>Event</TableHead>
                <TableHead className="hidden md:table-cell">Tx hash</TableHead>
                <TableHead>Block</TableHead>
                <TableHead className="hidden lg:table-cell">Actor</TableHead>
                <TableHead className="hidden xl:table-cell">Value</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden lg:table-cell">Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((event) => (
                <TableRow
                  key={event.id}
                  data-claim-id={event.claimId}
                  data-event-name={event.eventName}
                >
                  <TableCell>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {event.eventName}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-xs text-muted-foreground">
                        {truncateHash(event.txHash, 10, 8)}
                      </span>
                      <CopyButton value={event.txHash} label="Copy tx hash" />
                      <a
                        href={`${APP_CONFIG.explorerBaseUrl}/tx/${event.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="View on explorer"
                        className="text-muted-foreground transition-colors hover:text-primary"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono text-xs text-muted-foreground">
                      #{event.blockNumber.toLocaleString()}
                    </span>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="text-sm text-foreground">{event.actorName}</span>
                    <span className="block font-mono text-[11px] text-muted-foreground">
                      {truncateHash(event.actor, 6, 4)}
                    </span>
                  </TableCell>
                  <TableCell className="hidden xl:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {event.valueEth > 0 ? formatEth(event.valueEth) : "—"}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[event.status]}>{event.status}</Badge>
                  </TableCell>
                  <TableCell className="hidden lg:table-cell">
                    <span className="text-sm text-muted-foreground">
                      {formatDateTime(event.timestamp)}
                    </span>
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
