"use client";

import { RefreshCw, ShieldCheck } from "lucide-react";
import { claimService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { ClaimTable } from "@/components/claims/claim-table";
import { Button } from "@/components/ui/button";

export default function VerifierQueuePage() {
  const queue = useAsync(() => claimService.verificationQueue(), []);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Verification"
        title="Verification queue"
        description="Claims submitted and awaiting evidence review, oldest first."
        actions={
          <Button variant="outline" onClick={queue.refetch} disabled={queue.loading}>
            <RefreshCw className={queue.loading ? "animate-spin" : undefined} />
            Refresh
          </Button>
        }
      />
      <ClaimTable
        claims={queue.data ?? []}
        loading={queue.loading}
        error={queue.error}
        onRetry={queue.refetch}
        hrefBase="/verifier/claims"
        showCustomer
        emptyTitle="Queue is clear"
        emptyDescription="New claims will appear here as policyholders submit them."
        emptyAction={{ label: "Back to dashboard", href: "/verifier/dashboard" }}
      />
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        Every verification report is signed with your verifier wallet and anchored on-chain,
        creating an immutable audit trail.
      </div>
    </PageTransition>
  );
}
