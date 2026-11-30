import type { Role, User } from "@/types";
import { db, persistDb } from "@/lib/mock";
import { ServiceError, respond } from "./base";

export interface UserFilters {
  role?: Role | "all";
  search?: string;
  status?: User["status"] | "all";
}

/**
 * User service — mock implementation.
 *
 * TODO(api): GET /api/users, GET /api/users/:id, PATCH /api/users/:id/role
 */
export const userService = {
  async list(filters: UserFilters = {}): Promise<User[]> {
    return respond(() => {
      const { role = "all", search = "", status = "all" } = filters;
      const term = search.trim().toLowerCase();
      return db.users.filter((user) => {
        if (role !== "all" && user.role !== role) return false;
        if (status !== "all" && user.status !== status) return false;
        if (!term) return true;
        return (
          user.name.toLowerCase().includes(term) ||
          user.email.toLowerCase().includes(term) ||
          (user.organization ?? "").toLowerCase().includes(term) ||
          user.walletAddress.toLowerCase().includes(term)
        );
      });
    });
  },

  async getById(id: string): Promise<User> {
    return respond(() => {
      const user = db.users.find((u) => u.id === id);
      if (!user) throw new ServiceError(`User ${id} not found`, "NOT_FOUND");
      return user;
    });
  },

  async listByRole(role: Role): Promise<User[]> {
    return respond(() => db.users.filter((u) => u.role === role));
  },

  async representative(role: Role): Promise<User> {
    return respond(() => {
      const user = db.users.find((u) => u.role === role);
      if (!user) throw new ServiceError(`No user for role ${role}`, "NOT_FOUND");
      return user;
    });
  },

  async updateRole(id: string, role: Role): Promise<User> {
    return respond(() => {
      const user = db.users.find((u) => u.id === id);
      if (!user) throw new ServiceError(`User ${id} not found`, "NOT_FOUND");
      user.role = role;
      persistDb();
      return user;
    });
  },

  async setStatus(id: string, status: User["status"]): Promise<User> {
    return respond(() => {
      const user = db.users.find((u) => u.id === id);
      if (!user) throw new ServiceError(`User ${id} not found`, "NOT_FOUND");
      user.status = status;
      persistDb();
      return user;
    });
  },

  async stats(): Promise<{ total: number; byRole: Record<Role, number>; active: number }> {
    return respond(() => {
      const byRole = { customer: 0, verifier: 0, insurer: 0, admin: 0 } as Record<Role, number>;
      db.users.forEach((u) => {
        byRole[u.role] += 1;
      });
      return {
        total: db.users.length,
        byRole,
        active: db.users.filter((u) => u.status === "active").length,
      };
    });
  },
};
