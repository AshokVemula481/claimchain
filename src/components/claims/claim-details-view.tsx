"use client";

import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  FileStack,
  History,
  MapPin,
  ScrollText,
  ShieldCheck,
  User2,
} from "lucide-react";
import type { Claim, Role } from "@/types";
import { auditService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { CLAIM_STATUS_CONFIG, POLICY_TYPE_CONFIG } from "@/lib/constants";
import { formatCurrency, formatDate, formatDateTime, truncateHash } from "@/lib/format";
import { CopyButton } from "@/components/common/copy-button";
import { PageTransition } from "@/components/common/page-transition";
import { ClaimStatusBadge, FraudRiskBadge } from "@/components/common/status-badge";
import { ClaimTimeline } from "@/components/claims/claim-timeline";
import { DocumentList } from "@/components/claims/document-list";
import { FraudScoreGauge } from "@/components/charts/fraud-score-gauge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

export function ClaimDetailsView({
  claim,
  backHref,
  backLabel,
  role,
  actionBar,
}: {
  claim: Claim;
  backHref: string;
  backLabel: string;
  role: Role;
  actionBar?: React.ReactNode;
}) {
  const events = useAsync(() => auditService.list({ claimId: claim.id }), [claim.id]);
  const meta = POLICY_TYPE_CONFIG[claim.policyType];

  const summaryRows = [
    { icon: ScrollText, label: "Policy", value: `${claim.policyNumber} · ${meta.short}` },
    { icon: CalendarDays, label: "Incident date", value: formatDate(claim.incidentDate, "long") },
    { icon: MapPin, label: "Location", value: claim.location },
    { icon: User2, label: "Claimant", value: claim.customerName },
    { icon: ShieldCheck, label: "Insurer", value: claim.insurerName },
  ];

  return (
    <PageTransition className="space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        {backLabel}
      </Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight">
              {claim.claimNumber}
            </h1>
            <ClaimStatusBadge status={claim.status} />
            <FraudRiskBadge score={claim.fraudScore} />
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">{claim.description}</p>
          <p className="font-mono text-xs text-muted-foreground">
            tx {truncateHash(claim.txHash, 16, 10)}
          </p>
        </div>
        <div className="flex flex-col items-start gap-3 lg:items-end">
          <div className="text-left lg:text-right">
            <p className="text-xs text-muted-foreground">Claim amount</p>
            <p className="font-display text-3xl font-semibold tracking-tight">
              {formatCurrency(claim.amount, claim.currency)}
            </p>
          </div>
          {actionBar && <div className="flex flex-wrap gap-2">{actionBar}</div>}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Claim summary</CardTitle>
              <CardDescription>
                Submitted {formatDateTime(claim.submittedAt)} · updated{" "}
                {formatDateTime(claim.updatedAt)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2">
                {summaryRows.map((row) => (
                  <div key={row.label} className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                      <row.icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">{row.label}</dt>
                      <dd className="truncate text-sm font-medium text-foreground">{row.value}</dd>
                    </div>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-muted-foreground" />
                Claim timeline
              </CardTitle>
              <CardDescription>Every state change is signed and anchored on-chain.</CardDescription>
            </CardHeader>
            <CardContent>
              <ClaimTimeline claim={claim} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileStack className="h-4 w-4 text-muted-foreground" />
                Documents &amp; evidence ({claim.documents.length})
              </CardTitle>
              <CardDescription>Content-addressed and independently verifiable.</CardDescription>
            </CardHeader>
            <CardContent>
              <DocumentList documents={claim.documents} />
            </CardContent>
          </Card>

          {events.data && events.data.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Activity log</CardTitle>
                <CardDescription>On-chain events emitted for this claim.</CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {events.data.map((event) => (
                    <li key={event.id} className="flex items-start gap-3 text-sm">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {event.eventName}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            {formatDateTime(event.timestamp)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          by {event.actorName} · block #{event.blockNumber}
                        </p>
                      </div>
                      <CopyButton value={event.txHash} label="Copy tx hash" />
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Fraud risk score</CardTitle>
              <CardDescription>Automated pre-review signal.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FraudScoreGauge score={claim.fraudScore} />
              <div className="space-y-2 text-xs">
                {[
                  { label: "Document consistency", value: Math.max(10, 100 - claim.fraudScore) },
                  { label: "Value vs. policy", value: Math.max(20, 96 - claim.fraudScore / 2) },
                  { label: "Identity confidence", value: Math.max(30, 98 - claim.fraudScore / 3) },
                ].map((factor) => (
                  <div key={factor.label} className="space-y-1">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span>{factor.label}</span>
                      <span>{Math.round(factor.value)}%</span>
                    </div>
                    <Progress value={factor.value} className="h-1.5" />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-success" />
                Verifier report
              </CardTitle>
            </CardHeader>
            <CardContent>
              {claim.verifierReport ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">
                      {claim.verifierReport.verifierName}
                    </span>
                    <Badge
                      variant={
                        claim.verifierReport.recommendation === "approve"
                          ? "success"
                          : claim.verifierReport.recommendation === "reject"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {claim.verifierReport.recommendation.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(claim.verifierReport.verifiedAt)} · confidence{" "}
                    {claim.verifierReport.confidence}%
                  </p>
                  <p className="rounded-lg bg-secondary/40 p-3 text-xs text-muted-foreground">
                    {claim.verifierReport.comments}
                  </p>
                  <ul className="space-y-1.5">
                    {claim.verifierReport.checklist.map((item) => (
                      <li key={item.id} className="flex items-center gap-2 text-xs">
                        <span
                          className={cn(
                            "flex h-4 w-4 items-center justify-center rounded-full",
                            item.passed
                              ? "bg-success/15 text-success"
                              : "bg-destructive/15 text-destructive",
                          )}
                        >
                          {item.passed ? "✓" : "✕"}
                        </span>
                        <span className="text-muted-foreground">{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Verification is{" "}
                  {claim.status === "submitted" ? "awaiting assignment" : "in progress"}.
                </p>
              )}
            </CardContent>
          </Card>

          {(claim.decisionReason || claim.infoRequest) && (
            <Card
              className={cn(
                claim.status === "rejected"
                  ? "border-destructive/30"
                  : claim.status === "info_requested"
                    ? "border-warning/30"
                    : "border-success/30",
              )}
            >
              <CardHeader>
                <CardTitle>
                  {claim.status === "rejected"
                    ? "Rejection reason"
                    : claim.status === "info_requested"
                      ? "Information requested"
                      : "Decision note"}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  {claim.decisionReason ?? claim.infoRequest}
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>On-chain record</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Claim tx</span>
                <div className="flex items-center gap-1">
                  <span className="font-mono">{truncateHash(claim.txHash, 10, 8)}</span>
                  <CopyButton value={claim.txHash} label="Copy tx hash" />
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Status</span>
                <span className="text-foreground">{CLAIM_STATUS_CONFIG[claim.status].label}</span>
              </div>
              <p className="rounded-lg bg-success/5 p-3 text-success">
                Signed by {role === "customer" ? "you" : "the responsible party"} and verified
                on-chain.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </PageTransition>
  );
}
