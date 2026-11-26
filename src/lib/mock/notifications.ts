import type { Notification } from "@/types";
import { mockClaims } from "./claims";

export const mockNotifications: Notification[] = [
  {
    id: "ntf_001",
    title: "Claim approved",
    message: `Claim ${mockClaims[19].claimNumber} was approved for settlement.`,
    type: "success",
    read: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 26).toISOString(),
    href: "/customer/claims",
  },
  {
    id: "ntf_002",
    title: "Verification completed",
    message: `Evidence for ${mockClaims[13].claimNumber} was verified by the assigned surveyor.`,
    type: "info",
    read: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    href: "/customer/claims",
  },
  {
    id: "ntf_003",
    title: "Additional information required",
    message: `Please upload the itemised invoice to proceed with ${mockClaims[33].claimNumber}.`,
    type: "warning",
    read: false,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 9).toISOString(),
    href: "/customer/claims",
  },
  {
    id: "ntf_004",
    title: "Payout settled",
    message: `Funds for ${mockClaims[23].claimNumber} have been transferred to your wallet.`,
    type: "success",
    read: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    href: "/customer/claims",
  },
  {
    id: "ntf_005",
    title: "New verification task",
    message: "3 new claims were assigned to your verification queue.",
    type: "info",
    read: true,
    createdAt: new Date(Date.now() - 1000 * 60 * 60 * 40).toISOString(),
    href: "/verifier/queue",
  },
];
