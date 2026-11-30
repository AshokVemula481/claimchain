import type { ClaimStatus, PolicyStatus, PolicyType, Role } from "@/types";

const envOrDefault = (value: string | undefined, fallback: string) => value?.trim() || fallback;

const configuredChainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID);

export const APP_CONFIG = {
  name: "ClaimChain",
  tagline: "Transparent. Tamper-proof. Instant claims.",
  description:
    "A blockchain-based insurance claim management platform for health, vehicle, life and property cover.",
  chainName: "Sepolia",
  chainId:
    Number.isSafeInteger(configuredChainId) && configuredChainId > 0 ? configuredChainId : 11155111,
  rpcUrl: envOrDefault(process.env.NEXT_PUBLIC_RPC_URL, "https://rpc.sepolia.org"),
  explorerBaseUrl: "https://sepolia.etherscan.io",
  nativeCurrency: "ETH",
  defaultCurrency: "USD",
  supportEmail: "support@claimchain.io",
  contractAddress: envOrDefault(
    process.env.NEXT_PUBLIC_CONTRACT_ADDRESS,
    "0xA17c9F3d21bE04aC7F5e12d9B7c4431a9E3fB6D2",
  ),
  ipfsGateway: envOrDefault(process.env.NEXT_PUBLIC_IPFS_GATEWAY, "https://ipfs.io/ipfs"),
  apiUrl: envOrDefault(process.env.NEXT_PUBLIC_API_URL, "/api"),
} as const;

export interface StatusMeta {
  label: string;
  tone: "neutral" | "info" | "warning" | "success" | "danger" | "primary";
  description: string;
}

export const CLAIM_STATUS_CONFIG: Record<ClaimStatus, StatusMeta> = {
  submitted: {
    label: "Submitted",
    tone: "info",
    description: "Claim received and recorded on-chain.",
  },
  under_verification: {
    label: "Under Verification",
    tone: "warning",
    description: "A verifier is reviewing the submitted evidence.",
  },
  verified: {
    label: "Verified",
    tone: "primary",
    description: "Evidence verified and report submitted to the insurer.",
  },
  approved: {
    label: "Approved",
    tone: "success",
    description: "Insurer approved the claim and queued the payout.",
  },
  paid: {
    label: "Paid",
    tone: "success",
    description: "Settlement transferred to the policyholder.",
  },
  info_requested: {
    label: "Info Requested",
    tone: "warning",
    description: "Additional information is required from the customer.",
  },
  rejected: {
    label: "Rejected",
    tone: "danger",
    description: "The claim was declined by the insurer.",
  },
};

export const CLAIM_STATUS_ORDER: ClaimStatus[] = [
  "submitted",
  "under_verification",
  "verified",
  "approved",
  "paid",
];

export const POLICY_STATUS_CONFIG: Record<PolicyStatus, StatusMeta> = {
  active: { label: "Active", tone: "success", description: "Policy is in force." },
  pending: { label: "Pending", tone: "warning", description: "Awaiting activation on-chain." },
  expired: { label: "Expired", tone: "neutral", description: "Cover term has ended." },
  lapsed: { label: "Lapsed", tone: "danger", description: "Premium payment missed." },
};

export const FRAUD_THRESHOLDS = { high: 60, medium: 35 } as const;

export const DEFAULT_VERIFIER_CONFIDENCE = 85;

export function fraudRiskLevel(
  score: number,
  thresholds: { high: number; medium: number } = FRAUD_THRESHOLDS,
) {
  if (score >= thresholds.high) return { tone: "danger" as const, label: "High risk" };
  if (score >= thresholds.medium) return { tone: "warning" as const, label: "Medium risk" };
  return { tone: "success" as const, label: "Low risk" };
}

export const POLICY_TYPE_CONFIG: Record<
  PolicyType,
  { label: string; short: string; accent: string }
> = {
  health: { label: "Health Insurance", short: "Health", accent: "from-rose-500 to-pink-500" },
  vehicle: { label: "Vehicle Insurance", short: "Vehicle", accent: "from-sky-500 to-indigo-500" },
  life: { label: "Life Insurance", short: "Life", accent: "from-violet-500 to-purple-500" },
  property: {
    label: "Property Insurance",
    short: "Property",
    accent: "from-emerald-500 to-teal-500",
  },
};

export interface RoleMeta {
  label: string;
  short: string;
  description: string;
  home: string;
  badge: string;
}

export const ROLE_CONFIG: Record<Role, RoleMeta> = {
  customer: {
    label: "Customer",
    short: "Customer",
    description: "Policyholder — manage policies and submit claims.",
    home: "/customer/dashboard",
    badge: "Policyholder",
  },
  verifier: {
    label: "Verifier",
    short: "Verifier",
    description: "Hospital, garage or surveyor — validate claim evidence.",
    home: "/verifier/dashboard",
    badge: "Verifier",
  },
  insurer: {
    label: "Insurer",
    short: "Insurer",
    description: "Approver — review claims, issue policies and settle payouts.",
    home: "/insurer/dashboard",
    badge: "Insurer",
  },
  admin: {
    label: "Admin / Auditor",
    short: "Admin",
    description: "System oversight — users, roles, audit trail and settings.",
    home: "/admin/dashboard",
    badge: "Auditor",
  },
};

export const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  invoice: "Invoice",
  receipt: "Receipt",
  medical_report: "Medical Report",
  police_report: "Police Report",
  estimate: "Repair Estimate",
  photo: "Photo Evidence",
  identity: "Identity Document",
  other: "Other",
};

export const VERIFIER_CHECKLIST_TEMPLATE = [
  { id: "identity", label: "Policyholder identity matches policy records" },
  { id: "policy_active", label: "Policy was active on the incident date" },
  { id: "documents_complete", label: "All required documents are present and legible" },
  { id: "amount_consistent", label: "Claimed amount is consistent with evidence" },
  { id: "no_duplicate", label: "No duplicate or previously settled claim detected" },
  { id: "incident_authentic", label: "Incident details are authentic and coherent" },
];
