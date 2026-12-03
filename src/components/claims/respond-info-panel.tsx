"use client";

import { useRef, useState } from "react";
import { FileText, Info, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import type { Claim, Document, DocumentType } from "@/types";
import { formatBytes, truncateHash } from "@/lib/format";
import { hashFileContent } from "@/lib/chain/hash";
import { claimRegistryAddress, respondToInfoOnChain } from "@/lib/chain/claimWrites";
import {
  SignTransactionModal,
  type SignWrite,
  type SignWriteResult,
} from "@/components/claims/sign-transaction-modal";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
const MAX_RESPONSE_DOCUMENTS = 10;
const MAX_TOTAL_DOCUMENTS = 20;
const ALLOWED_EXTENSIONS = ["pdf", "jpg", "jpeg", "png"];
const ALLOWED_MIME_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/jpg"]);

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

export function RespondInfoPanel({
  claim,
  onUpdated,
}: {
  claim: Claim;
  onUpdated: (claim: Claim) => void;
}) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [signOpen, setSignOpen] = useState(false);
  const [hashing, setHashing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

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
    if (documents.length + accepted.length > MAX_RESPONSE_DOCUMENTS) {
      toast.error(`Attach at most ${MAX_RESPONSE_DOCUMENTS} files in one response.`);
      return;
    }
    if (claim.documents.length + documents.length + accepted.length > MAX_TOTAL_DOCUMENTS) {
      toast.error(`A claim can hold at most ${MAX_TOTAL_DOCUMENTS} documents in total.`);
      return;
    }

    setHashing(true);
    try {
      const next = await Promise.all(
        accepted.map(async (file) => {
          const contentHash = await hashFileContent(file);
          return {
            id: `doc_${file.name}_${file.size}_${contentHash.slice(2, 10)}`,
            name: file.name,
            type: inferDocType(file),
            size: file.size,
            mimeType: file.type || "application/octet-stream",
            ipfsHash: contentHash,
            contentHash,
            uploadedAt: new Date().toISOString(),
            verifiedOnChain: false,
            uploadedBy: "policyholder",
          } satisfies Document;
        }),
      );
      const known = new Set(
        [...claim.documents, ...documents].map(
          (document) => document.contentHash ?? document.ipfsHash,
        ),
      );
      if (next.some((document) => known.has(document.ipfsHash))) {
        toast.error("One of these files is already attached to this claim.");
        return;
      }
      setDocuments((prev) => [...prev, ...next]);
      toast.success(`${next.length} document(s) ready to submit`);
    } catch {
      toast.error("Could not hash the selected files. Please try again.");
    } finally {
      setHashing(false);
    }
  };

  const handleChainWrite: SignWrite = async ({ onSubmitted }): Promise<SignWriteResult> => {
    if (documents.length === 0) {
      throw new Error("Attach at least one new document");
    }
    const outcome = await respondToInfoOnChain(
      claim.id,
      documents.map((document) => document.contentHash ?? document.ipfsHash),
      documents,
      { onSubmitted },
    );
    onUpdated(outcome.claim);
    toast.success("Information submitted", {
      description: "The claim is back under verification.",
    });
    return { receipt: outcome.receipt };
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Info className="h-4 w-4 text-warning" />
          Additional information needed
        </CardTitle>
        <CardDescription>
          {claim.infoRequest ?? "Your insurer has asked for more evidence."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png"
            className="hidden"
            onChange={(e) => void addFiles(e.target.files)}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => inputRef.current?.click()}
            disabled={hashing}
          >
            {hashing ? <Loader2 className="animate-spin" /> : <Upload />}
            Attach evidence
          </Button>
          <p className="mt-2 text-xs text-muted-foreground">
            PDF, JPG or PNG up to 10MB. Files are hashed locally and only the hash is stored
            on-chain.
          </p>
        </div>

        {documents.length > 0 && (
          <ul className="space-y-2">
            {documents.map((document) => (
              <li
                key={document.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
                  <FileText className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{document.name}</p>
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {formatBytes(document.size)} · {truncateHash(document.ipfsHash, 8, 6)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() =>
                    setDocuments((prev) => prev.filter((item) => item.id !== document.id))
                  }
                  aria-label={`Remove ${document.name}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end">
          <Button
            variant="gradient"
            onClick={() => {
              if (documents.length === 0) {
                toast.error("Attach at least one new document");
                return;
              }
              setSignOpen(true);
            }}
            disabled={hashing || documents.length === 0}
          >
            <Upload />
            Submit &amp; sign
          </Button>
        </div>

        <SignTransactionModal
          open={signOpen}
          onOpenChange={setSignOpen}
          to={claimRegistryAddress()}
          valueEth={0}
          description={`Respond to information request · ${claim.claimNumber}`}
          confirmLabel="Sign & submit evidence"
          write={handleChainWrite}
        />
      </CardContent>
    </Card>
  );
}
