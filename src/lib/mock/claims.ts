import type {
  Claim,
  ClaimStatus,
  Document,
  DocumentType,
  PolicyType,
  TimelineStep,
  VerifierReport,
} from "@/types";
import { VERIFIER_CHECKLIST_TEMPLATE } from "@/lib/constants";
import { mockPolicies } from "./policies";
import { mockUsers } from "./users";
import {
  createRng,
  daysAgo,
  daysBetween,
  intBetween,
  randomHex,
  randomIpfsHash,
  randomTxHash,
} from "./rng";

const rng = createRng(31415926);

const STATUS_PLAN: ClaimStatus[] = [
  "submitted",
  "submitted",
  "submitted",
  "submitted",
  "submitted",
  "submitted",
  "under_verification",
  "under_verification",
  "under_verification",
  "under_verification",
  "under_verification",
  "under_verification",
  "under_verification",
  "verified",
  "verified",
  "verified",
  "verified",
  "verified",
  "approved",
  "approved",
  "approved",
  "approved",
  "approved",
  "paid",
  "paid",
  "paid",
  "paid",
  "paid",
  "paid",
  "paid",
  "paid",
  "paid",
  "paid",
  "info_requested",
  "info_requested",
  "info_requested",
  "rejected",
  "rejected",
  "rejected",
  "rejected",
];

const INCIDENTS: Record<PolicyType, { description: string; location: string }[]> = {
  health: [
    {
      description: "Emergency appendectomy and 4-day hospital admission at St. Martin's General.",
      location: "St. Martin's General Hospital, London",
    },
    {
      description: "Day-surgery for torn meniscus following a football injury.",
      location: "Riverside Orthopaedic Clinic, Manchester",
    },
    {
      description: "Extended physiotherapy programme (12 sessions) post shoulder dislocation.",
      location: "Northside Physio & Rehab",
    },
    {
      description: "Diagnostic MRI and specialist consultation for recurring migraines.",
      location: "Beacon Neurology Centre",
    },
  ],
  vehicle: [
    {
      description: "Rear-end collision at a roundabout; bumper, boot and sensor damage.",
      location: "A406 North Circular, London",
    },
    {
      description: "Windscreen shattered by road debris on the motorway; full replacement.",
      location: "M1 Junction 12 southbound",
    },
    {
      description: "Kerbed alloy wheel and damaged tyre on unlit road; alignment affected.",
      location: "Residential street, Leeds",
    },
    {
      description: "Parked vehicle struck overnight; driver door and mirror damaged.",
      location: "Multi-storey car park, Birmingham",
    },
  ],
  property: [
    {
      description: "Burst pipe under kitchen floor; water damage to flooring and cabinetry.",
      location: "14 Camden Row, London",
    },
    {
      description: "Storm damage — roof tiles displaced, ceiling water ingress.",
      location: "Riverside Court, Manchester",
    },
    {
      description: "Attempted burglary; forced rear door and stolen electronics.",
      location: "88 Kingsway High Street",
    },
    {
      description: "Fire damage in utility room; smoke damage to adjacent walls.",
      location: "Dockside Industrial Park, Unit 12",
    },
  ],
  life: [
    {
      description: "Critical illness diagnosis claim — supporting oncology report provided.",
      location: "The Royal Marsden Hospital",
    },
    {
      description: "Terminal illness accelerated benefit claim.",
      location: "St. Thomas' Hospital, London",
    },
    {
      description: "Permanent disability benefit claim following workplace accident.",
      location: "Northgate Occupational Health",
    },
    {
      description: "Death benefit claim submitted by named beneficiary.",
      location: "Not applicable",
    },
  ],
};

const DOC_TYPES_BY_POLICY: Record<PolicyType, DocumentType[]> = {
  health: ["medical_report", "invoice", "receipt", "identity"],
  vehicle: ["police_report", "estimate", "photo", "invoice"],
  property: ["photo", "estimate", "invoice", "police_report"],
  life: ["medical_report", "identity", "other"],
};

const DOC_NAMES: Record<DocumentType, string> = {
  invoice: "Service Invoice",
  receipt: "Payment Receipt",
  medical_report: "Medical Report",
  police_report: "Police Report",
  estimate: "Repair Estimate",
  photo: "Damage Photo",
  identity: "Identity Document",
  other: "Supporting Document",
};

function buildDocuments(
  type: PolicyType,
  verified: boolean,
  count: number,
  uploadedAt: string,
): Document[] {
  const pool = DOC_TYPES_BY_POLICY[type];
  const docs: Document[] = [];
  for (let i = 0; i < count; i += 1) {
    const docType = pool[i % pool.length];
    const extension = docType === "photo" ? "jpg" : "pdf";
    docs.push({
      id: `doc_${randomHex(rng, 8)}`,
      name: `${DOC_NAMES[docType]}-${String(i + 1).padStart(2, "0")}.${extension}`,
      type: docType,
      size: intBetween(rng, 180_000, 4_800_000),
      mimeType: docType === "photo" ? "image/jpeg" : "application/pdf",
      ipfsHash: randomIpfsHash(rng),
      uploadedAt,
      verifiedOnChain: verified,
      uploadedBy: "policyholder",
    });
  }
  return docs;
}

const STEP_LABELS: Record<ClaimStatus, string> = {
  submitted: "Claim Submitted",
  under_verification: "Under Verification",
  verified: "Evidence Verified",
  approved: "Claim Approved",
  paid: "Payout Settled",
  info_requested: "Information Requested",
  rejected: "Claim Rejected",
};

function buildTimeline(
  status: ClaimStatus,
  submittedAt: string,
  policyType: PolicyType,
  documents: Document[],
  customer: { wallet: string; name: string },
  verifier: (typeof mockUsers)[number],
  submissionHash: string,
): TimelineStep[] {
  const insurer = mockUsers.filter((u) => u.role === "insurer")[0];

  const submitted = new Date(submittedAt).getTime();
  const day = 86_400_000;

  const steps: TimelineStep[] = [
    {
      status: "submitted",
      label: STEP_LABELS.submitted,
      actor: customer.wallet,
      actorName: customer.name,
      timestamp: submittedAt,
      note: `${documents.length} document(s) attached and hashed to IPFS.`,
      txHash: submissionHash,
    },
  ];

  const pushVerification = () =>
    steps.push({
      status: "under_verification",
      label: STEP_LABELS.under_verification,
      actor: verifier.walletAddress,
      actorName: verifier.name,
      timestamp: new Date(submitted + day * 1).toISOString(),
      note: "Assigned to verification queue.",
    });

  const pushVerified = () =>
    steps.push({
      status: "verified",
      label: STEP_LABELS.verified,
      actor: verifier.walletAddress,
      actorName: verifier.name,
      timestamp: new Date(submitted + day * 3).toISOString(),
      note: "Evidence checklist completed and signed.",
      txHash: `0x${randomHex(rng, 64)}`,
    });

  const pushApproved = () =>
    steps.push({
      status: "approved",
      label: STEP_LABELS.approved,
      actor: insurer.walletAddress,
      actorName: insurer.name,
      timestamp: new Date(submitted + day * 5).toISOString(),
      note: "Approved for settlement.",
      txHash: `0x${randomHex(rng, 64)}`,
    });

  const pushPaid = () =>
    steps.push({
      status: "paid",
      label: STEP_LABELS.paid,
      actor: insurer.walletAddress,
      actorName: insurer.name,
      timestamp: new Date(submitted + day * 6).toISOString(),
      note: "Funds transferred to policyholder wallet.",
      txHash: `0x${randomHex(rng, 64)}`,
    });

  if (status === "submitted") return steps;

  if (status === "info_requested") {
    pushVerification();
    steps.push({
      status: "info_requested",
      label: STEP_LABELS.info_requested,
      actor: insurer.walletAddress,
      actorName: insurer.name,
      timestamp: new Date(submitted + day * 2).toISOString(),
      note: "Additional documentation required to proceed.",
    });
    return steps;
  }

  if (status === "rejected") {
    pushVerification();
    if (rng() > 0.4) pushVerified();
    steps.push({
      status: "rejected",
      label: STEP_LABELS.rejected,
      actor: insurer.walletAddress,
      actorName: insurer.name,
      timestamp: new Date(submitted + day * 4).toISOString(),
      note: "Claim did not meet policy conditions.",
    });
    return steps;
  }

  pushVerification();
  if (status === "under_verification") return steps;

  pushVerified();
  if (status === "verified") return steps;

  pushApproved();
  if (status === "approved") return steps;

  pushPaid();
  return steps;
}

const activePolicies = mockPolicies.filter((policy) => policy.status === "active");

export const mockClaims: Claim[] = STATUS_PLAN.map((status, i) => {
  const needsActivePolicy = ["verified", "approved", "paid"].includes(status);
  const policyPool = needsActivePolicy ? activePolicies : mockPolicies;
  const policy = policyPool[i % policyPool.length];
  const incidentSet = INCIDENTS[policy.type];
  const incident = incidentSet[i % incidentSet.length];
  const submittedDaysAgo = intBetween(rng, 1, 120);
  const submittedAt = daysAgo(submittedDaysAgo, intBetween(rng, 0, 20));
  const submittedMs = new Date(submittedAt).getTime();
  const policyStartMs = new Date(policy.startDate).getTime();
  const policyEndMs = new Date(policy.endDate).getTime();
  const earliestMs = Math.max(policyStartMs, submittedMs - 30 * 86_400_000);
  const latestMs = Math.min(submittedMs, policyEndMs);
  const incidentMs =
    latestMs >= earliestMs ? submittedMs - intBetween(rng, 1, 5) * 86_400_000 : latestMs;
  const incidentDate = new Date(Math.min(Math.max(incidentMs, earliestMs), latestMs))
    .toISOString()
    .slice(0, 10);
  const verified = needsActivePolicy;
  const documents = buildDocuments(policy.type, verified, intBetween(rng, 2, 5), submittedAt);

  const base = policy.coverageAmount * (0.04 + rng() * 0.32);
  const amount = Math.round(base / 10) * 10;
  const fraudScore =
    status === "rejected"
      ? intBetween(rng, 62, 91)
      : status === "info_requested"
        ? intBetween(rng, 40, 68)
        : intBetween(rng, 4, 34);

  const verifier = mockUsers.filter((u) => u.role === "verifier")[i % 3];
  const submissionHash = randomTxHash(rng);

  const claim: Claim = {
    id: `clm_${String(i + 1).padStart(3, "0")}`,
    claimNumber: `CLM-2026-${String(2400 + i).padStart(4, "0")}`,
    policyId: policy.id,
    policyNumber: policy.policyNumber,
    policyType: policy.type,
    customerId: policy.customerId,
    customerName: policy.customerName,
    insurerId: policy.insurerId,
    insurerName: policy.insurerName,
    amount,
    currency: "USD",
    status,
    incidentDate,
    submittedAt,
    updatedAt: submittedAt,
    description: incident.description,
    location: incident.location,
    documents,
    timeline: [],
    fraudScore,
    txHash: submissionHash,
    settlementDays: status === "paid" ? intBetween(rng, 2, 9) : undefined,
  };

  const customerWallet =
    mockUsers.find((u) => u.id === policy.customerId)?.walletAddress ??
    "0x0000000000000000000000000000000000000000";
  claim.timeline = buildTimeline(
    status,
    submittedAt,
    policy.type,
    documents,
    {
      wallet: customerWallet,
      name: policy.customerName,
    },
    verifier,
    submissionHash,
  );
  const lastStep = [...claim.timeline].reverse().find((s) => s.timestamp);
  claim.updatedAt = lastStep?.timestamp ?? submittedAt;

  if (["verified", "approved", "paid", "rejected"].includes(status)) {
    claim.verifierId = verifier.id;
    claim.verifierReport = buildVerifierReport(
      claim,
      verifier.name,
      verifier.walletAddress,
      status === "rejected",
    );
  }

  if (status === "approved" || status === "paid") {
    claim.decisionReason = "Evidence verified and within policy coverage limits.";
  }
  if (status === "rejected") {
    claim.decisionReason = "Claimed incident is not covered under the active policy terms.";
  }
  if (status === "info_requested") {
    claim.infoRequest =
      "Please provide the original itemised invoice and a copy of the police reference number.";
  }

  return claim;
});

function buildVerifierReport(
  claim: Claim,
  verifierName: string,
  walletAddress: string,
  rejected: boolean,
): VerifierReport {
  const verifiedAt = new Date(new Date(claim.submittedAt).getTime() + 86_400_000 * 3).toISOString();
  const checklist = VERIFIER_CHECKLIST_TEMPLATE.map((item, idx) => ({
    id: item.id,
    label: item.label,
    passed: rejected ? idx !== 3 && rng() > 0.2 : rng() > 0.08,
    note: undefined,
  }));
  return {
    id: `vr_${randomHex(rng, 8)}`,
    claimId: claim.id,
    verifiedBy: walletAddress,
    verifierName,
    verifiedAt,
    checklist,
    recommendation: rejected ? "reject" : "approve",
    comments: rejected
      ? "Claimed amount does not align with the supporting estimate and policy exclusions apply."
      : "All evidence matches the reported incident. Recommend approval for settlement.",
    confidence: rejected ? intBetween(rng, 55, 78) : intBetween(rng, 82, 99),
  };
}

export function claimsByCustomer(customerId: string): Claim[] {
  return mockClaims.filter((c) => c.customerId === customerId);
}

export function averageSettlementDays(claims: Claim[]): number {
  const paid = claims.filter((c) => c.status === "paid" && c.settlementDays != null);
  if (!paid.length) return 0;
  return Math.round(paid.reduce((sum, c) => sum + (c.settlementDays ?? 0), 0) / paid.length);
}

export function claimAgeDays(claim: Claim): number {
  return daysBetween(claim.submittedAt, new Date().toISOString());
}
