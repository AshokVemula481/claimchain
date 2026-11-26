import type { Notification } from "@/types";
import { db } from "@/lib/mock";
import { respond } from "./base";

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
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
    );
  },

  async unreadCount(): Promise<number> {
    return respond(() => db.notifications.filter((n) => !n.read).length);
  },

  async markRead(id: string): Promise<void> {
    await respond(() => {
      const item = db.notifications.find((n) => n.id === id);
      if (item) item.read = true;
    });
  },

  async markAllRead(): Promise<void> {
    await respond(() => {
      db.notifications.forEach((n) => {
        n.read = true;
      });
    });
  },
};
