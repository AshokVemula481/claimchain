"use client";

import { useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Policy, PolicyDraft, PolicyType, User } from "@/types";
import { policyService } from "@/services";
import { POLICY_TYPE_CONFIG } from "@/lib/constants";
import { isChainMode } from "@/lib/chain/config";
import {
  createPolicyOnChain,
  policyRegistryAddress,
  type PolicyWriteHooks,
} from "@/lib/chain/policyWrites";
import { SignTransactionModal, type SignWrite } from "@/components/claims/sign-transaction-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface FormState {
  customerId: string;
  type: PolicyType;
  coverageAmount: string;
  premium: string;
  deductible: string;
  startDate: string;
  endDate: string;
  assetDescription: string;
}

const today = new Date().toISOString().slice(0, 10);
const nextYear = new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10);

const EMPTY: FormState = {
  customerId: "",
  type: "health",
  coverageAmount: "",
  premium: "",
  deductible: "",
  startDate: today,
  endDate: nextYear,
  assetDescription: "",
};

export function IssuePolicyDialog({
  customers,
  onCreated,
}: {
  customers: User[];
  onCreated: (policy: Policy) => void;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<PolicyDraft | null>(null);
  const chainMode = isChainMode();

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const reset = () => setForm(EMPTY);

  const handleSubmit = async () => {
    if (!form.customerId) return toast.error("Select a customer");
    if (!form.assetDescription.trim()) return toast.error("Describe the insured asset");
    const coverage = Number(form.coverageAmount);
    const premium = Number(form.premium);
    const deductible = Number(form.deductible);
    if (!(coverage > 0)) return toast.error("Enter a valid coverage amount");
    if (!(premium > 0)) return toast.error("Enter a valid premium");
    if (!(deductible >= 0)) return toast.error("Enter a valid deductible");
    if (new Date(form.startDate) >= new Date(form.endDate)) {
      return toast.error("End date must be after the start date");
    }

    const draft: PolicyDraft = {
      customerId: form.customerId,
      type: form.type,
      coverageAmount: coverage,
      premium,
      deductible,
      startDate: form.startDate,
      endDate: form.endDate,
      assetDescription: form.assetDescription.trim(),
    };

    if (chainMode) {
      setPendingDraft(draft);
      setOpen(false);
      setSignOpen(true);
      return;
    }

    setSubmitting(true);
    try {
      const policy = await policyService.create(draft);
      onCreated(policy);
      toast.success("Policy issued", { description: `${policy.policyNumber} created as pending.` });
      reset();
      setOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not issue the policy");
    } finally {
      setSubmitting(false);
    }
  };

  const handleChainWrite: SignWrite = async ({ onSubmitted }) => {
    if (!pendingDraft) throw new Error("No policy draft is ready.");
    const hooks: PolicyWriteHooks = { onSubmitted };
    const { policy, receipt } = await createPolicyOnChain(pendingDraft, hooks);
    onCreated(policy);
    toast.success("Policy issued", {
      description: `${policy.policyNumber} is active on-chain.`,
    });
    return {
      receipt,
      committed: { href: "/insurer/policies", label: "View policies" },
    };
  };

  const selectedCustomer = customers.find((customer) => customer.id === form.customerId);

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogTrigger asChild>
          <Button variant="gradient">
            <Plus />
            Issue policy
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Issue a new policy</DialogTitle>
            <DialogDescription>
              {chainMode
                ? "Draft a policy for a customer. It is issued and active on-chain immediately."
                : "Draft a policy for a customer. It is created as pending until activated on-chain."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="policy-customer">Customer</Label>
              <Select value={form.customerId} onValueChange={(v) => set("customerId", v)}>
                <SelectTrigger id="policy-customer">
                  <SelectValue placeholder="Select a customer" />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((customer) => (
                    <SelectItem key={customer.id} value={customer.id}>
                      {customer.name} · {customer.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="policy-type">Policy type</Label>
              <Select value={form.type} onValueChange={(v) => set("type", v as PolicyType)}>
                <SelectTrigger id="policy-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(POLICY_TYPE_CONFIG) as PolicyType[]).map((type) => (
                    <SelectItem key={type} value={type}>
                      {POLICY_TYPE_CONFIG[type].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="policy-coverage">Coverage amount (USD)</Label>
              <Input
                id="policy-coverage"
                type="number"
                min={0}
                value={form.coverageAmount}
                onChange={(e) => set("coverageAmount", e.target.value)}
                placeholder="100000"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="policy-premium">Annual premium (USD)</Label>
              <Input
                id="policy-premium"
                type="number"
                min={0}
                value={form.premium}
                onChange={(e) => set("premium", e.target.value)}
                placeholder="1200"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="policy-deductible">Deductible (USD)</Label>
              <Input
                id="policy-deductible"
                type="number"
                min={0}
                value={form.deductible}
                onChange={(e) => set("deductible", e.target.value)}
                placeholder="500"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="policy-start">Start date</Label>
              <Input
                id="policy-start"
                type="date"
                value={form.startDate}
                onChange={(e) => set("startDate", e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="policy-end">End date</Label>
              <Input
                id="policy-end"
                type="date"
                value={form.endDate}
                onChange={(e) => set("endDate", e.target.value)}
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="policy-asset">Insured asset / subject matter</Label>
              <Textarea
                id="policy-asset"
                rows={2}
                value={form.assetDescription}
                onChange={(e) => set("assetDescription", e.target.value)}
                placeholder="e.g. Comprehensive cover for a 2023 Toyota RAV4, VIN …"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="gradient" onClick={handleSubmit} disabled={submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : <Plus />}
              Issue policy
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {chainMode && pendingDraft && (
        <SignTransactionModal
          open={signOpen}
          onOpenChange={(next) => {
            setSignOpen(next);
            if (!next) {
              setPendingDraft(null);
              reset();
            }
          }}
          to={policyRegistryAddress()}
          valueEth={0}
          description={`Issue ${POLICY_TYPE_CONFIG[pendingDraft.type].label} policy · ${selectedCustomer?.name ?? ""}`}
          confirmLabel="Sign & issue policy"
          write={handleChainWrite}
        />
      )}
    </>
  );
}
