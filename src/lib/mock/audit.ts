import type { AuditEvent } from "@/types";
import { mockClaims } from "./claims";
import { mockPolicies } from "./policies";
import { mockUsers } from "./users";
import { createRng, intBetween, randomTxHash } from "./rng";

const rng = createRng(777001);

const STATUS_TO_EVENT: Record<string, string> = {
  submitted: "ClaimSubmitted",
  under_verification: "ClaimAssigned",
  verified: "EvidenceVerified",
  approved: "ClaimApproved",
  paid: "PayoutSettled",
  info_requested: "InfoRequested",
  rejected: "ClaimRejected",
};

function walletFor(idOrWallet: string): string {
  if (idOrWallet.startsWith("0x")) return idOrWallet;
  return mockUsers.find((user) => user.id === idOrWallet)?.walletAddress ?? idOrWallet;
}

const claimEvents: AuditEvent[] = [];

mockPolicies.forEach((policy) => {
  const insurerWallet = walletFor(policy.insurerId);
  const customerWallet = walletFor(policy.customerId);
  claimEvents.push({
    id: `evt_pol_${policy.id}`,
    eventName: "PolicyIssued",
    txHash: policy.txHash,
    blockNumber: intBetween(rng, 5_120_000, 6_480_000),
    actor: insurerWallet,
    actorName: policy.insurerName,
    policyId: policy.id,
    timestamp: policy.createdAt,
    gasUsed: intBetween(rng, 42_000, 128_000),
    status: "confirmed",
    from: insurerWallet,
    to: customerWallet,
    valueEth: 0,
  });
});

mockClaims.forEach((claim) => {
  const insurerWallet = walletFor(claim.insurerId);
  claim.timeline.forEach((step, idx) => {
    if (!step.timestamp) return;
    const actorWallet = walletFor(step.actor);
    claimEvents.push({
      id: `evt_${claim.id}_${idx}`,
      eventName: STATUS_TO_EVENT[step.status] ?? "ClaimUpdated",
      txHash: step.txHash ?? randomTxHash(rng),
      blockNumber: intBetween(rng, 5_120_000, 6_480_000),
      actor: actorWallet,
      actorName: step.actorName,
      claimId: claim.id,
      policyId: claim.policyId,
      timestamp: step.timestamp,
      gasUsed: intBetween(rng, 28_000, 96_000),
      status: "confirmed",
      from: actorWallet,
      to: insurerWallet,
      valueEth: 0,
    });
  });
});

const admin = mockUsers.find((user) => user.name === "Victor Adeyemi");
const subject = mockUsers.find((user) => user.name === "Clara Mendes");
const adminWallet = admin?.walletAddress ?? "0x0000000000000000000000000000000000000000";
const subjectWallet = subject?.walletAddress ?? "0x0000000000000000000000000000000000000000";

const roleEvents: AuditEvent[] = [
  {
    id: "evt_role_001",
    eventName: "RoleGranted",
    txHash: randomTxHash(rng),
    blockNumber: intBetween(rng, 5_120_000, 6_480_000),
    actor: adminWallet,
    actorName: admin?.name ?? "Platform admin",
    timestamp: new Date(Date.now() - 86_400_000 * 12).toISOString(),
    gasUsed: intBetween(rng, 30_000, 60_000),
    status: "confirmed",
    from: adminWallet,
    to: subjectWallet,
    valueEth: 0,
  },
  {
    id: "evt_role_002",
    eventName: "RoleRevoked",
    txHash: randomTxHash(rng),
    blockNumber: intBetween(rng, 5_120_000, 6_480_000),
    actor: adminWallet,
    actorName: admin?.name ?? "Platform admin",
    timestamp: new Date(Date.now() - 86_400_000 * 5).toISOString(),
    gasUsed: intBetween(rng, 30_000, 60_000),
    status: "confirmed",
    from: adminWallet,
    to: subjectWallet,
    valueEth: 0,
  },
];

export const mockAuditEvents: AuditEvent[] = [...claimEvents, ...roleEvents].sort(
  (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
);
