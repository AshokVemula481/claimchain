"use client";

import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { claimService } from "@/services";
import { useSessionStore } from "@/store/session";
import { useAsync } from "@/hooks/useAsync";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { TableSkeleton } from "@/components/common/skeletons";
import { ClaimTable } from "@/components/claims/claim-table";
import { Button } from "@/components/ui/button";

export default function CustomerClaimsPage() {
  const { user } = useSessionStore();

  if (!user) {
    return (
      <div className="space-y-6">
        <PageHeader title="My Claims" />
        <TableSkeleton />
      </div>
    );
  }
  return <ClaimsContent customerId={user.id} />;
}

function ClaimsContent({ customerId }: { customerId: string }) {
  const claims = useAsync(() => claimService.listByCustomer(customerId), [customerId]);

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Claims"
        title="My Claims"
        description="Every claim you've submitted, with live status and on-chain history."
        actions={
          <Button asChild variant="gradient">
            <Link href="/customer/claims/new">
              <FilePlus2 />
              Submit claim
            </Link>
          </Button>
        }
      />
      <ClaimTable
        claims={claims.data ?? []}
        loading={claims.loading}
        error={claims.error}
        onRetry={claims.refetch}
        hrefBase="/customer/claims"
        emptyAction={{ label: "Submit your first claim", href: "/customer/claims/new" }}
      />
    </PageTransition>
  );
}
