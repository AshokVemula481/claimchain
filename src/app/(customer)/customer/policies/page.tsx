"use client";

import { useState } from "react";
import Link from "next/link";
import { FilePlus2, Search, WalletCards } from "lucide-react";
import type { PolicyType } from "@/types";
import { policyService } from "@/services";
import { useSessionStore } from "@/store/session";
import { useAsync } from "@/hooks/useAsync";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { CardGridSkeleton } from "@/components/common/skeletons";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PolicyCard } from "@/components/policies/policy-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const TYPE_FILTERS: { value: PolicyType | "all"; label: string }[] = [
  { value: "all", label: "All types" },
  { value: "health", label: "Health" },
  { value: "vehicle", label: "Vehicle" },
  { value: "life", label: "Life" },
  { value: "property", label: "Property" },
];

export default function CustomerPoliciesPage() {
  const { user } = useSessionStore();

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Policies" />
        <CardGridSkeleton />
      </div>
    );
  }
  return <PoliciesContent customerId={user.id} />;
}

function PoliciesContent({ customerId }: { customerId: string }) {
  const [search, setSearch] = useState("");
  const [type, setType] = useState<PolicyType | "all">("all");
  const policies = useAsync(() => policyService.listByCustomer(customerId), [customerId]);

  const filtered = (policies.data ?? []).filter((policy) => {
    if (type !== "all" && policy.type !== type) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return (
      policy.policyNumber.toLowerCase().includes(term) ||
      policy.assetDescription.toLowerCase().includes(term)
    );
  });

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Cover"
        title="My Policies"
        description="Every policy you hold, its coverage, validity and the on-chain hash that proves it."
        actions={
          <Button asChild variant="gradient">
            <Link href="/customer/claims/new">
              <FilePlus2 />
              Submit claim
            </Link>
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search policies…"
            className="pl-9"
            aria-label="Search policies"
          />
        </div>
        <Select value={type} onValueChange={(v) => setType(v as PolicyType | "all")}>
          <SelectTrigger className="sm:w-[180px]" aria-label="Filter by type">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPE_FILTERS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {policies.loading ? (
        <CardGridSkeleton />
      ) : policies.error ? (
        <ErrorState message={policies.error} onRetry={policies.refetch} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={WalletCards}
          title="No policies found"
          description={
            search || type !== "all"
              ? "Try a different search or filter."
              : "You don't have any policies yet."
          }
        />
      ) : (
        <StaggerContainer className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((policy) => (
            <StaggerItem key={policy.id}>
              <PolicyCard policy={policy} />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </PageTransition>
  );
}
