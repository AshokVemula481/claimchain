export type Role = "customer" | "verifier" | "insurer" | "admin";

export type PolicyType = "health" | "vehicle" | "life" | "property";

export type PolicyStatus = "active" | "pending" | "expired" | "lapsed";

export type ClaimStatus =
  | "submitted"
  | "under_verification"
  | "verified"
  | "approved"
  | "paid"
  | "info_requested"
  | "rejected";

export type DocumentType =
  | "invoice"
  | "receipt"
  | "medical_report"
  | "police_report"
  | "estimate"
  | "photo"
  | "identity"
  | "other";

export type PayoutStatus = "pending" | "processing" | "paid" | "failed";

export type AuditStatus = "confirmed" | "pending" | "failed";

export type WalletProvider = "metamask" | "walletconnect" | "coinbase" | "dev";

export interface Wallet {
  address: string;
  chainId: number;
  network: string;
  balanceEth: number;
  provider: WalletProvider;
  connectedAt: string;
  /** Local dev account id. Never contains key material. */
  accountId?: string;
  /** Role detected from RoleManager for a dev account. */
  role?: Role;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  walletAddress: string;
  organization?: string;
  status: "active" | "suspended";
  joinedAt: string;
  lastActiveAt: string;
  claimsHandled?: number;
  avatarAccent?: string;
}

export interface Policy {
  id: string;
  policyNumber: string;
  type: PolicyType;
  status: PolicyStatus;
  customerId: string;
  customerName: string;
  insurerId: string;
  insurerName: string;
  coverageAmount: number;
  premium: number;
  deductible: number;
  currency: string;
  startDate: string;
  endDate: string;
  assetDescription: string;
  hash: string;
  txHash: string;
  createdAt: string;
}

export interface Document {
  id: string;
  name: string;
  type: DocumentType;
  size: number;
  mimeType: string;
  ipfsHash: string;
  contentHash?: string;
  uploadedAt: string;
  verifiedOnChain: boolean;
  uploadedBy: string;
}

export interface VerifierChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  note?: string;
}

export interface VerifierReport {
  id: string;
  claimId: string;
  verifiedBy: string;
  verifierName: string;
  verifiedAt: string;
  checklist: VerifierChecklistItem[];
  recommendation: "approve" | "reject" | "needs_info";
  comments: string;
  confidence: number;
}

export interface TimelineStep {
  status: ClaimStatus;
  label: string;
  actor: string;
  actorName: string;
  timestamp: string | null;
  note?: string;
  txHash?: string;
}

export interface Claim {
  id: string;
  claimNumber: string;
  policyId: string;
  policyNumber: string;
  policyType: PolicyType;
  customerId: string;
  customerName: string;
  insurerId: string;
  insurerName: string;
  amount: number;
  currency: string;
  status: ClaimStatus;
  incidentDate: string;
  submittedAt: string;
  updatedAt: string;
  description: string;
  location: string;
  documents: Document[];
  timeline: TimelineStep[];
  verifierId?: string;
  verifierReport?: VerifierReport;
  fraudScore: number;
  txHash: string;
  decisionReason?: string;
  infoRequest?: string;
  settlementDays?: number;
}

export interface AuditEvent {
  id: string;
  eventName: string;
  txHash: string;
  blockNumber: number;
  actor: string;
  actorName: string;
  claimId?: string;
  policyId?: string;
  timestamp: string;
  gasUsed: number;
  status: AuditStatus;
  from: string;
  to: string;
  valueEth: number;
}

export interface Payout {
  id: string;
  claimId: string;
  claimNumber: string;
  customerId: string;
  customerName: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  method: "bank_transfer" | "usdc" | "eth";
  createdAt: string;
  paidAt?: string;
  txHash: string;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
  read: boolean;
  createdAt: string;
  href?: string;
  customerId?: string;
}

export interface ClaimDraft {
  policyId: string;
  incidentDate: string;
  location: string;
  description: string;
  amount: number;
  documents: Document[];
}

export interface PolicyDraft {
  customerId: string;
  type: PolicyType;
  coverageAmount: number;
  premium: number;
  deductible: number;
  startDate: string;
  endDate: string;
  assetDescription: string;
}

export interface ClaimFilters {
  status?: ClaimStatus | "all";
  type?: PolicyType | "all";
  search?: string;
  sort?: "recent" | "amount_desc" | "amount_asc";
}

export interface PlatformSettings {
  fraudHighThreshold: number;
  fraudMediumThreshold: number;
  defaultVerifierConfidence: number;
  autoNotifyCustomers: boolean;
  publicAnalytics: boolean;
  strictDocumentVerification: boolean;
}

export interface DashboardStat {
  label: string;
  value: number;
  format: "currency" | "number" | "percent" | "days";
  delta?: number;
  trend?: "up" | "down" | "flat";
}
