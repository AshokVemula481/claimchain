"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CalendarClock,
  FilePlus2,
  FileStack,
  Receipt,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { claimService, policyService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { useNow } from "@/hooks/useUtilities";
import { POLICY_TYPE_CONFIG } from "@/lib/constants";
import { formatCurrency, formatDate, truncateHash } from "@/lib/format";
import { walletService } from "@/services";
import { PageTransition } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { DetailSkeleton } from "@/components/common/skeletons";
import { ErrorState } from "@/components/common/error-state";
import { EmptyState } from "@/components/common/empty-state";
import { PolicyStatusBadge } from "@/components/common/status-badge";
import { CopyButton } from "@/components/common/copy-button";
import { ActivityFeed } from "@/components/claims/activity-feed";
import { POLICY_ICONS } from "@/components/policies/policy-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export default function PolicyDetailsPage() {
  const params = useParams<{ id: string }>();
  const policy = useAsync(() => policyService.getById(params.id), [params.id]);
  const claims = useAsync(() => claimService.list(), []);
  const now = useNow();

  if (policy.loading) {
    return <DetailSkeleton />;
  }

  if (policy.error || !policy.data) {
    return (
      <ErrorState
        title="Policy not found"
        message={policy.error ?? "We couldn't find this policy."}
        onRetry={policy.refetch}
      />
    );
  }

  const data = policy.data;
  const Icon = POLICY_ICONS[data.type];
  const meta = POLICY_TYPE_CONFIG[data.type];
  const relatedClaims = (claims.data ?? []).filter((c) => c.policyId === data.id);

  const start = new Date(data.startDate).getTime();
  const end = new Date(data.endDate).getTime();
  const elapsed = Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100)));

  const detailRows = [
    { label: "Policyholder", value: data.customerName },
    { label: "Insurer", value: data.insurerName },
    { label: "Coverage amount", value: formatCurrency(data.coverageAmount, data.currency) },
    { label: "Annual premium", value: formatCurrency(data.premium, data.currency) },
    { label: "Deductible", value: formatCurrency(data.deductible, data.currency) },
    { label: "Valid from", value: formatDate(data.startDate, "long") },
    { label: "Valid until", value: formatDate(data.endDate, "long") },
  ];

  return (
    <PageTransition className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 w-fit text-muted-foreground">
        <Link href="/customer/policies">
          <ArrowLeft />
          Back to policies
        </Link>
      </Button>

      <PageHeader
        eyebrow={meta.label}
        title={data.policyNumber}
        description={data.assetDescription}
        actions={
          <Button asChild variant="gradient">
            <Link href="/customer/claims/new">
              <FilePlus2 />
              Claim on this policy
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <span
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br text-white",
                  meta.accent,
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <div className="flex-1">
                <CardTitle>{meta.label}</CardTitle>
                <p className="mt-0.5 text-sm text-muted-foreground">{data.policyNumber}</p>
              </div>
              <PolicyStatusBadge status={data.status} />
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
                {detailRows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-4 border-b border-border pb-3 last:border-0"
                  >
                    <dt className="text-sm text-muted-foreground">{row.label}</dt>
                    <dd className="text-sm font-medium text-foreground">{row.value}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileStack className="h-4 w-4 text-muted-foreground" />
                Claims on this policy
              </CardTitle>
            </CardHeader>
            <CardContent>
              {claims.loading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : relatedClaims.length > 0 ? (
                <ActivityFeed claims={relatedClaims} hrefBase="/customer/claims" />
              ) : (
                <EmptyState
                  icon={FileStack}
                  title="No claims on this policy"
                  description="If something happens, you can start a claim for this policy."
                  action={{ label: "Submit a claim", href: "/customer/claims/new" }}
                />
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-muted-foreground" />
                Term progress
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{formatDate(data.startDate, "short")}</span>
                <span className="font-medium text-foreground">{elapsed}%</span>
                <span className="text-muted-foreground">{formatDate(data.endDate, "short")}</span>
              </div>
              <Progress value={elapsed} />
              <p className="text-xs text-muted-foreground">
                {data.status === "active"
                  ? "Policy is in force and accepting claims."
                  : `Policy is currently ${data.status}.`}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-success" />
                On-chain proof
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-xs text-muted-foreground">Policy hash</p>
                <div className="mt-1 flex items-center gap-1">
                  <span className="font-mono text-xs text-foreground">
                    {truncateHash(data.hash, 14, 10)}
                  </span>
                  <CopyButton value={data.hash} label="Copy policy hash" />
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Issue transaction</p>
                <div className="mt-1 flex items-center gap-1">
                  <span className="font-mono text-xs text-foreground">
                    {truncateHash(data.txHash, 14, 10)}
                  </span>
                  <CopyButton value={data.txHash} label="Copy transaction hash" />
                  <Link
                    href={walletService.explorerUrl(data.txHash)}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-primary hover:underline"
                  >
                    Explorer
                  </Link>
                </div>
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-success/5 p-3 text-xs text-success">
                <Wallet className="h-4 w-4" />
                Anchored on-chain · immutable
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Receipt className="h-4 w-4 text-muted-foreground" />
                Billing
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Premium</span>
                <span className="font-medium text-foreground">
                  {formatCurrency(data.premium, data.currency)} / yr
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Next renewal</span>
                <span className="font-medium text-foreground">
                  {formatDate(data.endDate, "medium")}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
}
