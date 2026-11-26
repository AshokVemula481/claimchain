"use client";

import { ScrollText } from "lucide-react";
import { claimService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { ClaimTable } from "@/components/claims/claim-table";

export default function InsurerClaimsPage() {
  const claims = useAsync(() => claimService.list(), []);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Claims"
        title="Claim review"
        description="Every claim in the book, with verifier reports and full on-chain history."
      />
      <ClaimTable
        claims={claims.data ?? []}
        loading={claims.loading}
        error={claims.error}
        onRetry={claims.refetch}
        hrefBase="/insurer/claims"
        showCustomer
        emptyTitle="No claims yet"
        emptyDescription="Claims will appear here as policyholders submit them."
      />
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
        <ScrollText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        Approved claims automatically enter the payout queue. Settlements require an on-chain
        signature from the insurer wallet.
      </div>
    </PageTransition>
  );
}
