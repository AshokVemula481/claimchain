import type { Policy, PolicyStatus, PolicyType } from "@/types";
import { mockUsers } from "./users";
import {
  addDays,
  createRng,
  daysBetween,
  daysAgo,
  intBetween,
  randomTxHash,
  randomHex,
  roundTo,
} from "./rng";

const rng = createRng(99001122);

interface PolicySeed {
  type: PolicyType;
  asset: string;
  coverage: number;
  premium: number;
  deductible: number;
  status: PolicyStatus;
  startedDaysAgo: number;
  termDays: number;
}

const SEEDS: PolicySeed[] = [
  {
    type: "health",
    asset: "Family Health Cover — Amara Okafor & dependents",
    coverage: 250000,
    premium: 4200,
    deductible: 1500,
    status: "active",
    startedDaysAgo: 210,
    termDays: 365,
  },
  {
    type: "vehicle",
    asset: "2022 Tesla Model 3 Long Range — VIN 5YJ3E1EA7",
    coverage: 68000,
    premium: 1850,
    deductible: 750,
    status: "active",
    startedDaysAgo: 140,
    termDays: 365,
  },
  {
    type: "property",
    asset: "Residential property, 14 Camden Row, London",
    coverage: 480000,
    premium: 2100,
    deductible: 2500,
    status: "active",
    startedDaysAgo: 320,
    termDays: 365,
  },
  {
    type: "life",
    asset: "Term Life Policy — 20 year, Liam Whitfield",
    coverage: 1000000,
    premium: 1350,
    deductible: 0,
    status: "active",
    startedDaysAgo: 95,
    termDays: 7300,
  },
  {
    type: "health",
    asset: "Premium Health Plan — Sofia Marchetti",
    coverage: 500000,
    premium: 6800,
    deductible: 2000,
    status: "active",
    startedDaysAgo: 60,
    termDays: 365,
  },
  {
    type: "vehicle",
    asset: "2021 BMW X5 xDrive40i — VIN 5UXCR6C0",
    coverage: 74000,
    premium: 2250,
    deductible: 1000,
    status: "active",
    startedDaysAgo: 260,
    termDays: 365,
  },
  {
    type: "property",
    asset: "Retail unit, 88 Kingsway High St.",
    coverage: 620000,
    premium: 3900,
    deductible: 5000,
    status: "active",
    startedDaysAgo: 150,
    termDays: 365,
  },
  {
    type: "health",
    asset: "Individual Health Cover — Daniel Kim",
    coverage: 180000,
    premium: 3200,
    deductible: 1200,
    status: "pending",
    startedDaysAgo: 6,
    termDays: 365,
  },
  {
    type: "vehicle",
    asset: "2019 Honda Civic Sport — VIN 19XFC2F6",
    coverage: 42000,
    premium: 1400,
    deductible: 600,
    status: "active",
    startedDaysAgo: 300,
    termDays: 365,
  },
  {
    type: "life",
    asset: "Whole Life Policy — Priya Nair",
    coverage: 750000,
    premium: 5400,
    deductible: 0,
    status: "active",
    startedDaysAgo: 500,
    termDays: 10000,
  },
  {
    type: "property",
    asset: "Apartment 3B, Riverside Court, Manchester",
    coverage: 320000,
    premium: 1600,
    deductible: 1800,
    status: "active",
    startedDaysAgo: 75,
    termDays: 365,
  },
  {
    type: "health",
    asset: "Family Health Cover — Noah Bergström",
    coverage: 300000,
    premium: 4700,
    deductible: 1500,
    status: "lapsed",
    startedDaysAgo: 460,
    termDays: 365,
  },
  {
    type: "vehicle",
    asset: "2023 Ford F-150 Lightning — VIN 1FTVW1EL",
    coverage: 96000,
    premium: 2900,
    deductible: 1250,
    status: "active",
    startedDaysAgo: 30,
    termDays: 365,
  },
  {
    type: "property",
    asset: "Warehouse, Unit 12 Dockside Industrial Park",
    coverage: 1200000,
    premium: 8600,
    deductible: 10000,
    status: "active",
    startedDaysAgo: 240,
    termDays: 365,
  },
  {
    type: "life",
    asset: "Term Life Policy — Fatima Al-Sayed",
    coverage: 400000,
    premium: 980,
    deductible: 0,
    status: "expired",
    startedDaysAgo: 800,
    termDays: 365,
  },
];

const customers = mockUsers.filter((u) => u.role === "customer");
const insurers = mockUsers.filter((u) => u.role === "insurer");

export const mockPolicies: Policy[] = SEEDS.map((seed, i) => {
  const customer = customers[i % customers.length];
  const insurer = insurers[i % insurers.length];
  const startDate = daysAgo(seed.startedDaysAgo);
  const endDate = addDays(startDate, seed.termDays);
  const coverage = seed.coverage;
  const premium = seed.premium;
  return {
    id: `pol_${String(i + 1).padStart(3, "0")}`,
    policyNumber: `CC-${seed.type.slice(0, 2).toUpperCase()}-${startDate.slice(0, 4)}-${String(1000 + i * 7).padStart(4, "0")}`,
    type: seed.type,
    status: seed.status,
    customerId: customer.id,
    customerName: customer.name,
    insurerId: insurer.id,
    insurerName: insurer.name,
    coverageAmount: coverage,
    premium,
    deductible: seed.deductible,
    currency: "USD",
    startDate,
    endDate,
    assetDescription: seed.asset,
    hash: `0x${randomHex(rng, 64)}`,
    txHash: randomTxHash(rng),
    createdAt: startDate,
  };
});

export function policyTermProgress(policy: Policy): number {
  const total = daysBetween(policy.startDate, policy.endDate);
  const elapsed = daysBetween(policy.startDate, new Date().toISOString());
  return Math.min(100, Math.round((elapsed / total) * 100));
}

export { intBetween, roundTo };
