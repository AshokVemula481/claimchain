import type { Role, User } from "@/types";
import { createRng, daysAgo, randomAddress } from "./rng";

const rng = createRng(20240517);

const CUSTOMERS = [
  { name: "Amara Okafor", email: "amara.okafor@mail.com", accent: "#6366f1" },
  { name: "Liam Whitfield", email: "liam.whitfield@mail.com", accent: "#8b5cf6" },
  { name: "Sofia Marchetti", email: "sofia.marchetti@mail.com", accent: "#10b981" },
  { name: "Daniel Kim", email: "daniel.kim@mail.com", accent: "#f59e0b" },
  { name: "Priya Nair", email: "priya.nair@mail.com", accent: "#38bdf8" },
  { name: "Noah Bergström", email: "noah.bergstrom@mail.com", accent: "#f43f5e" },
  { name: "Fatima Al-Sayed", email: "fatima.alsayed@mail.com", accent: "#a78bfa" },
];

const VERIFIERS = [
  {
    name: "Dr. Helena Voss",
    email: "h.voss@stmartins-health.org",
    org: "St. Martin's Health",
    accent: "#ec4899",
  },
  {
    name: "Marcus Reid",
    email: "m.reid@autocare-inspect.io",
    org: "AutoCare Inspections",
    accent: "#0ea5e9",
  },
  {
    name: "Ingrid Larsson",
    email: "i.larsson@northsurvey.co",
    org: "NorthSurvey Assessors",
    accent: "#14b8a6",
  },
];

const INSURERS = [
  {
    name: "Jonathan Pierce",
    email: "j.pierce@claimchain-insure.io",
    org: "ClaimChain Assurance",
    accent: "#6366f1",
  },
  {
    name: "Rebecca Lang",
    email: "r.lang@claimchain-insure.io",
    org: "ClaimChain Assurance",
    accent: "#8b5cf6",
  },
];

const ADMINS = [
  {
    name: "Victor Adeyemi",
    email: "v.adeyemi@claimchain.io",
    org: "ClaimChain Foundation",
    accent: "#22c55e",
  },
  {
    name: "Clara Mendes",
    email: "c.mendes@claimchain.io",
    org: "ClaimChain Foundation",
    accent: "#eab308",
  },
];

function build(
  records: { name: string; email: string; org?: string; accent?: string }[],
  role: Role,
  idPrefix: string,
  startIndex: number,
): User[] {
  return records.map((record, index) => ({
    id: `${idPrefix}_${String(startIndex + index).padStart(3, "0")}`,
    name: record.name,
    email: record.email,
    role,
    walletAddress: randomAddress(rng),
    organization: record.org,
    status: "active",
    joinedAt: daysAgo(400 + index * 37),
    lastActiveAt: daysAgo(index),
    claimsHandled:
      role === "verifier" ? 40 + index * 23 : role === "insurer" ? 120 + index * 45 : undefined,
    avatarAccent: record.accent,
  }));
}

export const mockUsers: User[] = [
  ...build(CUSTOMERS, "customer", "usr", 1),
  ...build(VERIFIERS, "verifier", "usr", 8),
  ...build(INSURERS, "insurer", "usr", 11),
  ...build(ADMINS, "admin", "usr", 13),
];

export const mockedWalletAddress = "0x71C4b2F8a9E1d3C5B0f7A2e6D8c419B3a5F09A3f";
