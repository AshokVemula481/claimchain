"use client";

import { useState } from "react";
import { Banknote, CheckCircle2, Clock, Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { Payout } from "@/types";
import { payoutService } from "@/services";
import { useAsync } from "@/hooks/useAsync";
import { useSessionStore } from "@/store/session";
import { formatCurrency } from "@/lib/format";
import { PageTransition, StaggerContainer, StaggerItem } from "@/components/common/page-transition";
import { PageHeader } from "@/components/common/page-header";
import { StatCard } from "@/components/common/stat-card";
import { StatGridSkeleton } from "@/components/common/skeletons";
import { PayoutTable } from "@/components/payouts/payout-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

export default function InsurerPayoutsPage() {
  const { user, wallet } = useSessionStore();
  const payouts = useAsync(() => payoutService.list(), []);
  const stats = useAsync(() => payoutService.stats(), []);
  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<Payout | null>(null);

  const replacePayout = (updated: Payout) =>
    payouts.setData((payouts.data ?? []).map((p) => (p.id === updated.id ? updated : p)));

  const handleAdvance = async (payout: Payout) => {
    if (payout.status === "processing") {
      setConfirming(payout);
      return;
    }
    setAdvancingId(payout.id);
    try {
      const updated = await payoutService.updateStatus(payout.id, "processing");
      replacePayout(updated);
      toast.success("Payout processing", {
        description: `${payout.claimNumber} is being settled.`,
      });
      void stats.refetch();
    } catch (error) {
      toast.error("Could not start payout", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setAdvancingId(null);
    }
  };

  const handleConfirmSettle = async () => {
    if (!confirming) return;
    const walletAddress = wallet?.address ?? user?.walletAddress;
    if (!walletAddress) {
      toast.error("Connect a wallet to settle", {
        description: "A connected insurer wallet is required to sign the settlement.",
      });
      return;
    }
    const payout = confirming;
    setAdvancingId(payout.id);
    setConfirming(null);
    try {
      const result = await payoutService.settlePayout(payout.id, {
        wallet: walletAddress,
        name: user?.name ?? "Insurer",
      });
      replacePayout(result.payout);
      toast.success("Payout settled", { description: "Funds transferred to the policyholder." });
      void stats.refetch();
    } catch (error) {
      toast.error("Could not settle payout", {
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setAdvancingId(null);
    }
  };

  return (
    <PageTransition className="space-y-6">
      <PageHeader
        eyebrow="Settlements"
        title="Payouts"
        description="Track the settlement queue and release approved claim funds."
      />

      <StaggerContainer>
        {stats.loading ? (
          <StatGridSkeleton />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StaggerItem>
              <StatCard
                label="Pending"
                value={stats.data?.pending ?? 0}
                icon={Clock}
                accent="warning"
                hint="Awaiting processing"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Processing"
                value={stats.data?.processing ?? 0}
                icon={Loader2}
                accent="info"
                hint="In transit"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Paid"
                value={stats.data?.paid ?? 0}
                icon={CheckCircle2}
                accent="success"
                hint="Settled claims"
              />
            </StaggerItem>
            <StaggerItem>
              <StatCard
                label="Value settled"
                value={stats.data?.totalPaid ?? 0}
                format="currency"
                icon={Banknote}
                accent="primary"
                hint="Lifetime"
              />
            </StaggerItem>
          </div>
        )}
      </StaggerContainer>

      <PayoutTable
        payouts={payouts.data ?? []}
        loading={payouts.loading}
        error={payouts.error}
        onRetry={payouts.refetch}
        onAdvance={handleAdvance}
        advancingId={advancingId}
      />

      <Dialog open={confirming !== null} onOpenChange={(open) => !open && setConfirming(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Settle this payout?</DialogTitle>
            <DialogDescription>
              This signs and releases funds for {confirming?.claimNumber} to{" "}
              {confirming?.customerName}. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border border-border bg-secondary/40 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Amount</span>
              <span className="font-semibold text-foreground">
                {formatCurrency(confirming?.amount ?? 0, confirming?.currency)}
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(null)}>
              Cancel
            </Button>
            <Button
              variant="gradient"
              onClick={handleConfirmSettle}
              disabled={advancingId !== null}
            >
              {advancingId ? <Loader2 className="animate-spin" /> : <CheckCircle2 />}
              Sign &amp; settle
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageTransition>
  );
}
