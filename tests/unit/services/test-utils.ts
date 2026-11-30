import type { ClaimDraft, Document, PlatformSettings, Policy } from "@/types";
import type { VerificationInput } from "@/services/claimService";
import { claimService } from "@/services/claimService";
import { db, resetDb } from "@/lib/mock";
import { DEFAULT_SETTINGS, useUIStore } from "@/store/ui";
import { useSessionStore } from "@/store/session";

export const customerActor = {
  id: "usr_001",
  name: "Amara Okafor",
  wallet: "0xCustomerWallet",
  insurerId: "usr_011",
  insurerName: "Jonathan Pierce",
};

export const verifierActor = { wallet: "0xVerifierWallet", name: "Dr. Helena Voss" };
export const insurerActor = { wallet: "0xInsurerWallet", name: "Jonathan Pierce" };

export function resetTestState(settings: Partial<PlatformSettings> = {}): void {
  resetDb();
  useUIStore.getState().saveSettings({ ...DEFAULT_SETTINGS, ...settings });
  useSessionStore.setState({
    wallet: null,
    user: null,
    role: "customer",
    isConnecting: false,
    hasHydrated: true,
  });
}

export function firstActivePolicy(): Policy {
  const policy = db.policies.find((item) => item.status === "active");
  if (!policy) throw new Error("Seed data has no active policy");
  return policy;
}

export function makeDocument(id: string, name: string): Document {
  return {
    id,
    name,
    type: "invoice",
    size: 2048,
    mimeType: "application/pdf",
    ipfsHash: "bafybeigfakehashforunit tests0000000000000000000000000000",
    uploadedAt: "2026-01-11T10:00:00.000Z",
    verifiedOnChain: false,
    uploadedBy: customerActor.id,
  };
}

export function makeDraft(policyId: string): ClaimDraft {
  return {
    policyId,
    incidentDate: "2026-01-10",
    location: "12 Test Street, London",
    description: "Insured equipment failed during the covered incident and required replacement.",
    amount: 1250,
    documents: [makeDocument("doc_unit_1", "invoice.pdf"), makeDocument("doc_unit_2", "photo.jpg")],
  };
}

export function makeVerificationInput(
  recommendation: VerificationInput["recommendation"] = "approve",
): VerificationInput {
  return {
    checklist: [{ id: "identity", label: "Identity confirmed", passed: true }],
    recommendation,
    comments: "Evidence reviewed and consistent with the policy.",
    confidence: 90,
    verifierId: "usr_008",
    verifierName: verifierActor.name,
    verifierWallet: verifierActor.wallet,
  };
}

export async function verifyAllDocuments(claimId: string): Promise<void> {
  const claim = await claimService.getById(claimId);
  for (const document of claim.documents) {
    await claimService.markDocumentVerified(claimId, document.id, true);
  }
}
