import { FileImage, FileText, FileCheck2, FileSignature, IdCard } from "lucide-react";
import type { Document, DocumentType } from "@/types";
import { DOCUMENT_TYPE_LABELS } from "@/lib/constants";
import { formatBytes, truncateHash } from "@/lib/format";
import { CopyButton } from "@/components/common/copy-button";
import { VerifiedOnChainBadge } from "@/components/common/status-badge";
import { cn } from "@/lib/utils";

const DOC_ICONS: Record<DocumentType, React.ComponentType<{ className?: string }>> = {
  invoice: FileText,
  receipt: FileText,
  medical_report: FileSignature,
  police_report: FileCheck2,
  estimate: FileText,
  photo: FileImage,
  identity: IdCard,
  other: FileText,
};

export function DocumentList({
  documents,
  className,
}: {
  documents: Document[];
  className?: string;
}) {
  return (
    <ul className={cn("space-y-2.5", className)}>
      {documents.map((doc) => {
        const Icon = DOC_ICONS[doc.type];
        return (
          <li
            key={doc.id}
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-primary/30"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{doc.name}</p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <span>{DOCUMENT_TYPE_LABELS[doc.type] ?? doc.type}</span>
                <span className="text-border">•</span>
                <span>{formatBytes(doc.size)}</span>
                <span className="text-border">•</span>
                <span className="font-mono">ipfs {truncateHash(doc.ipfsHash, 8, 6)}</span>
                <CopyButton value={doc.ipfsHash} label="Copy IPFS hash" />
              </div>
            </div>
            {doc.verifiedOnChain && <VerifiedOnChainBadge className="hidden sm:inline-flex" />}
          </li>
        );
      })}
    </ul>
  );
}
