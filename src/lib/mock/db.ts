import type { AuditEvent, Claim, Notification, Payout, Policy, User } from "@/types";
import { mockUsers } from "./users";
import { mockPolicies } from "./policies";
import { mockClaims } from "./claims";
import { mockAuditEvents } from "./audit";
import { mockNotifications } from "./notifications";
import { mockPayouts } from "./payouts";

/**
 * In-memory mock database.
 *
 * This is the ONLY place seed data lives. Services read and mutate these
 * arrays (cloned so the original seed constants stay intact). When the real
 * backend is connected, delete this module and have services call the REST
 * API / web3 contracts instead.
 */
export interface MockDb {
  users: User[];
  policies: Policy[];
  claims: Claim[];
  audit: AuditEvent[];
  notifications: Notification[];
  payouts: Payout[];
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export const db: MockDb = {
  users: clone(mockUsers),
  policies: clone(mockPolicies),
  claims: clone(mockClaims),
  audit: clone(mockAuditEvents),
  notifications: clone(mockNotifications),
  payouts: clone(mockPayouts),
};

export function resetDb(): void {
  db.users = clone(mockUsers);
  db.policies = clone(mockPolicies);
  db.claims = clone(mockClaims);
  db.audit = clone(mockAuditEvents);
  db.notifications = clone(mockNotifications);
  db.payouts = clone(mockPayouts);
}
