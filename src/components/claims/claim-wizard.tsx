"use client";

import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CloudUpload,
  FileText,
  Trash2,
  Upload,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import type { Document, DocumentType, Policy } from "@/types";
import { claimService } from "@/services";
import { APP_CONFIG } from "@/lib/constants";
import { formatBytes, formatCurrency, formatDate, truncateHash } from "@/lib/format";
import { pseudoIpfsHash } from "@/lib/hash";
import { hashFileContent } from "@/lib/chain/hash";
import { isChainMode } from "@/lib/chain/config";
import { claimRegistryAddress, submitClaimOnChain } from "@/lib/chain/claimWrites";
import { useSessionStore } from "@/store/session";
import { POLICY_ICONS } from "@/components/policies/policy-card";
import { POLICY_TYPE_CONFIG } from "@/lib/constants";
import {
  SignTransactionModal,
  type SignResult,
  type SignWrite,
  type SignWriteResult,
} from "@/components/claims/sign-transaction-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { cn } from "@/lib/utils";

const schema = z.object({
  policyId: z.string().min(1, "Select a policy to continue"),
  incidentDate: z.string().min(1, "Select the incident date"),
  location: z.string().min(3, "Enter the incident location"),
  description: z.string().min(15, "Describe what happened in at least 15 characters"),
  amount: z
    .string()
    .min(1, "Enter the claim amount")
    .refine((v) => !Number.isNaN(Number(v)) && Number(v) > 0, "Amount must be greater than zero")
    .refine((v) => Number(v) <= 10_000_000, "Amount looks unusually high"),
});

type FormValues = z.infer<typeof schema>;

const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = ["pdf", "jpg", "jpeg", "png"];
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/jpg"]);

const STEPS = [
  { title: "Select policy", description: "Which cover does this claim relate to?" },
  { title: "Incident details", description: "Tell us what happened." },
  { title: "Documents", description: "Attach evidence for verification." },
  { title: "Review", description: "Confirm and sign on-chain." },
];

function inferDocType(file: File): DocumentType {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("image/")) return "photo";
  if (name.includes("police")) return "police_report";
  if (name.includes("medical") || name.includes("report")) return "medical_report";
  if (name.includes("invoice")) return "invoice";
  if (name.includes("receipt")) return "receipt";
  if (name.includes("estimate") || name.includes("quote")) return "estimate";
  if (name.includes("id") || name.includes("passport")) return "identity";
  return "other";
}

function fileValidationError(file: File): string | null {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_EXTENSIONS.includes(extension)) {
    return `${file.name} must be a PDF, JPG or PNG file.`;
  }
  if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
    return `${file.name} has an unsupported file type.`;
  }
  if (file.size > MAX_DOCUMENT_SIZE) {
    return `${file.name} exceeds the 10MB limit.`;
  }
  return null;
}

export function ClaimWizard({ policies }: { policies: Policy[] }) {
  const { user, wallet } = useSessionStore();
  const [step, setStep] = useState(0);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [dragging, setDragging] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const chainMode = isChainMode();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { policyId: "", incidentDate: "", location: "", description: "", amount: "" },
  });

  const values = useWatch({ control: form.control }) as FormValues;
  const selectedPolicy = policies.find((p) => p.id === values.policyId);

  const goNext = async () => {
    const fieldsByStep: (keyof FormValues)[][] = [
      ["policyId"],
      ["incidentDate", "location", "description", "amount"],
      [],
      [],
    ];
    const valid = await form.trigger(fieldsByStep[step]);
    if (!valid) return;
    if (step === 1 && selectedPolicy && chainMode) {
      if (
        values.incidentDate < selectedPolicy.startDate.slice(0, 10) ||
        values.incidentDate > selectedPolicy.endDate.slice(0, 10)
      ) {
        toast.error("The incident date falls outside the policy cover period.");
        return;
      }
      if (Number(values.amount) > selectedPolicy.coverageAmount) {
        toast.error("The claimed amount exceeds the policy coverage.");
        return;
      }
    }
    if (step === 2 && documents.length === 0) {
      toast.error("Please attach at least one document");
      return;
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const goBack = () => setStep((s) => Math.max(0, s - 1));

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const accepted: File[] = [];
    const errors: string[] = [];
    Array.from(files).forEach((file) => {
      const error = fileValidationError(file);
      if (error) errors.push(error);
      else accepted.push(file);
    });
    if (errors.length > 0) {
      toast.error("Some files were not added", { description: errors.join(" ") });
    }
    if (accepted.length === 0) return;
    const limit = chainMode ? 10 : Number.POSITIVE_INFINITY;
    if (documents.length + accepted.length > limit) {
      toast.error(`You can attach at most ${limit} documents to a claim.`);
      return;
    }

    let next: Document[];
    try {
      next = await Promise.all(
        accepted.map(async (file) => {
          const contentHash = chainMode ? await hashFileContent(file) : undefined;
          return {
            id: `doc_${file.name}_${file.size}_${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            type: inferDocType(file),
            size: file.size,
            mimeType: file.type || "application/octet-stream",
            ipfsHash: contentHash ?? pseudoIpfsHash(),
            contentHash,
            uploadedAt: new Date().toISOString(),
            verifiedOnChain: false,
            uploadedBy: "policyholder",
          };
        }),
      );
    } catch {
      toast.error("Could not hash the selected files. Please try again.");
      return;
    }
    setDocuments((prev) => [...prev, ...next]);
    toast.success(`${next.length} document(s) added`, {
      description: chainMode
        ? "Files have been hashed locally; only the hashes are anchored on-chain."
        : "Files have been hashed and pinned to IPFS (simulated).",
    });
  };

  const removeDocument = (id: string) => setDocuments((prev) => prev.filter((d) => d.id !== id));

  const handleCommitted = async (txHash: string): Promise<SignResult> => {
    if (!user || !selectedPolicy) throw new Error("Missing session or policy");
    const walletAddress = wallet?.address ?? user.walletAddress;
    if (!walletAddress) throw new Error("Connect a wallet to submit a claim");
    const claim = await claimService.submit(
      {
        policyId: selectedPolicy.id,
        incidentDate: values.incidentDate,
        location: values.location,
        description: values.description,
        amount: Number(values.amount),
        documents,
      },
      {
        id: user.id,
        name: user.name,
        wallet: walletAddress,
        insurerId: selectedPolicy.insurerId,
        insurerName: selectedPolicy.insurerName,
      },
      txHash,
    );
    toast.success("Claim submitted", {
      description: `${claim.claimNumber} is now being processed.`,
    });
    return { href: `/customer/claims/${claim.id}`, label: "View my claim" };
  };

  const handleChainWrite: SignWrite = async ({ onSubmitted }): Promise<SignWriteResult> => {
    if (!selectedPolicy) throw new Error("Missing selected policy");
    const outcome = await submitClaimOnChain(
      {
        policyId: selectedPolicy.id,
        incidentDate: values.incidentDate,
        location: values.location,
        description: values.description,
        amount: Number(values.amount),
        documents,
      },
      { onSubmitted },
    );
    toast.success("Claim submitted", {
      description: `${outcome.claim.claimNumber} is now being processed.`,
    });
    return {
      receipt: outcome.receipt,
      committed: {
        href: `/customer/claims/${outcome.claim.id}`,
        label: "View my claim",
      },
    };
  };

  return (
    <div className="space-y-6">
      <Stepper step={step} />

      <Form {...form}>
        <form onSubmit={(e) => e.preventDefault()}>
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25 }}
            >
              {step === 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Choose a policy</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <FormField
                      control={form.control}
                      name="policyId"
                      render={({ field }) => (
                        <FormItem>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {policies.map((policy) => {
                              const Icon = POLICY_ICONS[policy.type];
                              const meta = POLICY_TYPE_CONFIG[policy.type];
                              const active = field.value === policy.id;
                              return (
                                <button
                                  key={policy.id}
                                  type="button"
                                  onClick={() => field.onChange(policy.id)}
                                  className={cn(
                                    "flex items-start gap-3 rounded-xl border p-4 text-left transition-all hover:border-primary/40",
                                    active
                                      ? "border-primary bg-primary/5 shadow-lift"
                                      : "border-border",
                                  )}
                                  aria-pressed={active}
                                >
                                  <span
                                    className={cn(
                                      "flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br text-white",
                                      meta.accent,
                                    )}
                                  >
                                    <Icon className="h-5 w-5" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="flex items-center justify-between gap-2">
                                      <span className="text-sm font-semibold text-foreground">
                                        {meta.short}
                                      </span>
                                      {active && <CheckCircle2 className="h-4 w-4 text-primary" />}
                                    </span>
                                    <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                                      {policy.policyNumber}
                                    </span>
                                    <span className="mt-1 block text-xs text-muted-foreground">
                                      Cover{" "}
                                      {formatCurrency(policy.coverageAmount, policy.currency, {
                                        compact: true,
                                      })}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>
              )}

              {step === 1 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Incident details</CardTitle>
                  </CardHeader>
                  <CardContent className="grid gap-5 sm:grid-cols-2">
                    <FormField
                      control={form.control}
                      name="incidentDate"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Date of incident</FormLabel>
                          <FormControl>
                            <Input
                              type="date"
                              max={new Date().toISOString().slice(0, 10)}
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="amount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Claimed amount ({APP_CONFIG.defaultCurrency})</FormLabel>
                          <FormControl>
                            <Input type="number" min={1} step="1" placeholder="0" {...field} />
                          </FormControl>
                          {selectedPolicy && (
                            <p className="text-xs text-muted-foreground">
                              Policy cover {formatCurrency(selectedPolicy.coverageAmount)} ·
                              deductible {formatCurrency(selectedPolicy.deductible)}
                            </p>
                          )}
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="location"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel>Location</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g. St. Martin's General Hospital, London"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem className="sm:col-span-2">
                          <FormLabel>What happened?</FormLabel>
                          <FormControl>
                            <Textarea
                              rows={4}
                              placeholder="Describe the incident, what was damaged or treated, and any relevant context."
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </CardContent>
                </Card>
              )}

              {step === 2 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Upload documents</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => inputRef.current?.click()}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragging(false);
                        addFiles(e.dataTransfer.files);
                      }}
                      className={cn(
                        "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-10 text-center transition-colors",
                        dragging
                          ? "border-primary bg-primary/5"
                          : "border-border hover:border-primary/40",
                      )}
                      aria-label="Upload documents"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <CloudUpload className="h-6 w-6" />
                      </span>
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Drag &amp; drop files here, or click to browse
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          PDF, JPG or PNG up to 10MB · hashed to IPFS on upload
                        </p>
                      </div>
                      <input
                        ref={inputRef}
                        type="file"
                        multiple
                        accept=".pdf,.jpg,.jpeg,.png"
                        className="hidden"
                        onChange={(e) => addFiles(e.target.files)}
                      />
                    </div>

                    {documents.length > 0 ? (
                      <ul className="space-y-2">
                        {documents.map((doc) => (
                          <li
                            key={doc.id}
                            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
                          >
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                              <FileText className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-foreground">
                                {doc.name}
                              </p>
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {formatBytes(doc.size)} · {truncateHash(doc.ipfsHash, 8, 6)}
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => removeDocument(doc.id)}
                              aria-label={`Remove ${doc.name}`}
                              className="text-muted-foreground hover:text-destructive"
                            >
                              <Trash2 />
                            </Button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-center text-xs text-muted-foreground">
                        At least one document is required.
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}

              {step === 3 && selectedPolicy && (
                <div className="space-y-4">
                  <Card>
                    <CardHeader>
                      <CardTitle>Review your claim</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <ReviewRow
                        label="Policy"
                        value={`${selectedPolicy.policyNumber} · ${POLICY_TYPE_CONFIG[selectedPolicy.type].short}`}
                      />
                      <ReviewRow
                        label="Claimed amount"
                        value={formatCurrency(Number(values.amount), selectedPolicy.currency)}
                      />
                      <ReviewRow
                        label="Incident date"
                        value={formatDate(values.incidentDate, "long")}
                      />
                      <ReviewRow label="Location" value={values.location} />
                      <ReviewRow label="Description" value={values.description} />
                      <ReviewRow label="Documents" value={`${documents.length} file(s) attached`} />
                    </CardContent>
                  </Card>
                  <div className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/30 p-4 text-sm text-muted-foreground">
                    <WalletCards className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    Submitting will request a wallet signature and anchor your claim to the{" "}
                    {APP_CONFIG.chainName}. You can track it afterwards in My Claims.
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-6 flex items-center justify-between gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={goBack}
              disabled={step === 0}
              className={cn(step === 0 && "invisible")}
            >
              <ArrowLeft />
              Back
            </Button>

            {step < STEPS.length - 1 ? (
              <Button type="button" variant="gradient" onClick={goNext}>
                Continue
                <ArrowRight />
              </Button>
            ) : (
              <Button type="button" variant="gradient" onClick={() => setSignOpen(true)}>
                <Upload />
                Submit &amp; sign
              </Button>
            )}
          </div>
        </form>
      </Form>

      <SignTransactionModal
        open={signOpen}
        onOpenChange={setSignOpen}
        to={chainMode ? claimRegistryAddress() : APP_CONFIG.contractAddress}
        valueEth={chainMode ? 0 : 0.0006}
        description={`Submit claim · ${selectedPolicy?.policyNumber ?? ""}`}
        confirmLabel="Sign & submit claim"
        onCommitted={chainMode ? undefined : handleCommitted}
        write={chainMode ? handleChainWrite : undefined}
      />
    </div>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-border pb-3 last:border-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="max-w-md text-sm font-medium text-foreground sm:text-right">{value}</span>
    </div>
  );
}

function Stepper({ step }: { step: number }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        {STEPS.map((item, index) => (
          <div key={item.title} className="flex flex-1 items-center gap-2 last:flex-none">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold transition-colors",
                  index < step && "border-success bg-success text-white",
                  index === step && "border-primary bg-primary text-white",
                  index > step && "border-border text-muted-foreground",
                )}
              >
                {index < step ? <CheckCircle2 className="h-4 w-4" /> : index + 1}
              </span>
              <span className="hidden sm:block">
                <span
                  className={cn(
                    "block text-xs font-semibold",
                    index === step ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {item.title}
                </span>
                <span className="hidden text-[11px] text-muted-foreground lg:block">
                  {item.description}
                </span>
              </span>
            </div>
            {index < STEPS.length - 1 && (
              <span
                className={cn("mx-2 h-px flex-1", index < step ? "bg-success/50" : "bg-border")}
              />
            )}
          </div>
        ))}
      </div>
      <Progress value={((step + 1) / STEPS.length) * 100} className="h-1" />
    </div>
  );
}
