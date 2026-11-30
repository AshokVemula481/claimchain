import type { Claim, ClaimStatus, Notification } from "@/types";
import { db, persistDb } from "@/lib/mock";
import { useUIStore } from "@/store/ui";
import { mockId, respond } from "./base";

const STATUS_NOTIFICATIONS: Record<
  ClaimStatus,
  { title: string; message: string; type: Notification["type"] }
> = {
  submitted: {
    title: "Claim submitted",
    message: "was submitted and anchored on-chain.",
    type: "info",
  },
  under_verification: {
    title: "Verification started",
    message: "is now under verification.",
    type: "info",
  },
  verified: {
    title: "Evidence verified",
    message: "passed evidence verification.",
    type: "success",
  },
  approved: {
    title: "Claim approved",
    message: "was approved by your insurer.",
    type: "success",
  },
  paid: {
    title: "Payout settled",
    message: "was settled. Funds are on their way.",
    type: "success",
  },
  info_requested: {
    title: "More information requested",
    message: "needs additional information.",
    type: "warning",
  },
  rejected: {
    title: "Claim declined",
    message: "was declined by your insurer.",
    type: "error",
  },
};

export function createStatusNotification(claim: Claim, status: ClaimStatus): void {
  if (!useUIStore.getState().settings.autoNotifyCustomers) return;
  const meta = STATUS_NOTIFICATIONS[status];
  db.notifications.unshift({
    id: mockId("ntf"),
    title: meta.title,
    message: `${claim.claimNumber} ${meta.message}`,
    type: meta.type,
    read: false,
    createdAt: new Date().toISOString(),
    href: `/customer/claims/${claim.id}`,
    customerId: claim.customerId,
  });
}

/**
 * Notification service — mock implementation.
 *
 * TODO(api): GET /api/notifications, PATCH /api/notifications/:id/read
 * TODO(ws): subscribe to a websocket channel for real-time notifications.
 */
export const notificationService = {
  async list(): Promise<Notification[]> {
    return respond(() =>
      [...db.notifications].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    );
  },

  async unreadCount(): Promise<number> {
    return respond(() => db.notifications.filter((n) => !n.read).length);
  },

  async markRead(id: string): Promise<void> {
    await respond(() => {
      const item = db.notifications.find((n) => n.id === id);
      if (item) item.read = true;
      persistDb();
    });
  },

  async markAllRead(): Promise<void> {
    await respond(() => {
      db.notifications.forEach((n) => {
        n.read = true;
      });
      persistDb();
    });
  },
};
