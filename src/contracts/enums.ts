// GENERATED FILE, DO NOT EDIT

export const CLAIM_STATUS_TO_CONTRACT = {
  submitted: 0,
  under_verification: 1,
  info_requested: 2,
  verified: 3,
  approved: 4,
  rejected: 5,
  paid: 6,
} as const;

export type ClaimStatusKey = keyof typeof CLAIM_STATUS_TO_CONTRACT;

export const CLAIM_STATUS_FROM_CONTRACT: readonly ClaimStatusKey[] = [
  "submitted",
  "under_verification",
  "info_requested",
  "verified",
  "approved",
  "rejected",
  "paid",
] as const;

export const POLICY_STATUS_TO_CONTRACT = {
  active: 0,
  pending: 1,
  expired: 2,
  lapsed: 3,
} as const;

export type PolicyStatusKey = keyof typeof POLICY_STATUS_TO_CONTRACT;

export const POLICY_STATUS_FROM_CONTRACT: readonly PolicyStatusKey[] = [
  "active",
  "pending",
  "expired",
  "lapsed",
] as const;

export const POLICY_TYPE_TO_CONTRACT = {
  health: 0,
  vehicle: 1,
  life: 2,
  property: 3,
} as const;

export type PolicyTypeKey = keyof typeof POLICY_TYPE_TO_CONTRACT;

export const POLICY_TYPE_FROM_CONTRACT: readonly PolicyTypeKey[] = [
  "health",
  "vehicle",
  "life",
  "property",
] as const;
