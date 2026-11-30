import type { AuditEvent, Claim, Notification, Payout, Policy, User } from "@/types";
import { mockUsers } from "./users";
import { mockPolicies } from "./policies";
import { mockClaims } from "./claims";
import { mockAuditEvents } from "./audit";
import { mockNotifications } from "./notifications";
import { mockPayouts } from "./payouts";

/**
 * In-memory mock database, mirrored to localStorage so the demo survives a
 * refresh. This is the ONLY place seed data lives. Services read and mutate
 * these arrays. When the real backend is connected, delete this module and
 * have services call the REST API / web3 contracts instead.
 */
export interface MockDb {
  users: User[];
  policies: Policy[];
  claims: Claim[];
  audit: AuditEvent[];
  notifications: Notification[];
  payouts: Payout[];
}

const STORAGE_KEY = "claimchain-demo-db";
const DB_VERSION = 1;
const COLLECTIONS = ["users", "policies", "claims", "audit", "notifications", "payouts"] as const;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function seedDb(): MockDb {
  return {
    users: clone(mockUsers),
    policies: clone(mockPolicies),
    claims: clone(mockClaims),
    audit: clone(mockAuditEvents),
    notifications: clone(mockNotifications),
    payouts: clone(mockPayouts),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function hasStrings(item: Record<string, unknown>, keys: string[]): boolean {
  return keys.every((key) => typeof item[key] === "string");
}

function isMockDb(value: unknown): value is MockDb {
  if (!isRecord(value)) return false;
  if (
    !COLLECTIONS.every(
      (key) =>
        Array.isArray(value[key]) &&
        value[key].every((item) => isRecord(item) && typeof item.id === "string"),
    )
  ) {
    return false;
  }
  return (
    (value.claims as Record<string, unknown>[]).every(
      (claim) =>
        hasStrings(claim, ["id", "status", "customerId"]) &&
        Array.isArray(claim.documents) &&
        Array.isArray(claim.timeline),
    ) &&
    (value.policies as Record<string, unknown>[]).every((policy) =>
      hasStrings(policy, ["id", "status", "customerId"]),
    ) &&
    (value.users as Record<string, unknown>[]).every((user) => hasStrings(user, ["id", "role"])) &&
    (value.notifications as Record<string, unknown>[]).every(
      (notification) =>
        hasStrings(notification, ["id", "title", "message"]) &&
        typeof notification.read === "boolean",
    ) &&
    (value.payouts as Record<string, unknown>[]).every((payout) =>
      hasStrings(payout, ["id", "claimId", "status"]),
    ) &&
    (value.audit as Record<string, unknown>[]).every((event) =>
      hasStrings(event, ["id", "eventName", "timestamp"]),
    )
  );
}

function loadDb(): MockDb {
  if (typeof window === "undefined") return seedDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedDb();
    const parsed = JSON.parse(raw) as { version?: unknown; data?: unknown } | null;
    if (parsed?.version !== DB_VERSION || !isMockDb(parsed.data)) return seedDb();
    return parsed.data;
  } catch {
    return seedDb();
  }
}

export const db: MockDb = loadDb();

export function persistDb(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: DB_VERSION, data: db }));
  } catch {
    // Storage unavailable or full — keep working with the in-memory DB.
  }
}

export function resetDb(): void {
  Object.assign(db, seedDb());
  persistDb();
}
