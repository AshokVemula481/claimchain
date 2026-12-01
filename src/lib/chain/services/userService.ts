import type { Role, User } from "@/types";
import { ServiceError } from "@/services/base";
import { chainCall } from "../errors";
import { loadChainSnapshot, normalizeAddress } from "../data";

type UserService = typeof import("@/services/userService").userService;
type UserFilters = Parameters<UserService["list"]>[0];

function unavailable(): never {
  throw new ServiceError("Not available yet (Phase 6E)", "NOT_AVAILABLE");
}

export const chainUserService = {
  async list(filters: UserFilters = {}): Promise<User[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const { role = "all", search = "", status = "all" } = filters;
      const term = search.trim().toLowerCase();
      return snapshot.users.filter((user) => {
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
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const user =
        snapshot.userById.get(id.toLowerCase()) ?? snapshot.userByAddress.get(normalizeAddress(id));
      if (!user) throw new ServiceError(`User ${id} not found`, "NOT_FOUND");
      return user;
    });
  },

  async listByRole(role: Role): Promise<User[]> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      return snapshot.users.filter((user) => user.role === role);
    });
  },

  async representative(role: Role): Promise<User> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const user = snapshot.users.find((item) => item.role === role);
      if (!user) throw new ServiceError(`No user for role ${role}`, "NOT_FOUND");
      return user;
    });
  },

  async updateRole(): Promise<User> {
    return unavailable();
  },

  async setStatus(): Promise<User> {
    return unavailable();
  },

  async stats(): Promise<{ total: number; byRole: Record<Role, number>; active: number }> {
    return chainCall(async () => {
      const snapshot = await loadChainSnapshot();
      const byRole = { customer: 0, verifier: 0, insurer: 0, admin: 0 } as Record<Role, number>;
      snapshot.users.forEach((user) => {
        byRole[user.role] += 1;
      });
      return {
        total: snapshot.users.length,
        byRole,
        active: snapshot.users.filter((user) => user.status === "active").length,
      };
    });
  },
} satisfies UserService;
