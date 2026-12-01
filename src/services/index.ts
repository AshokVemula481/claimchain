import { isChainMode } from "@/lib/chain/config";
import type { PolicyType } from "@/types";
import { userService as mockUserService } from "./userService";
import { policyService as mockPolicyService } from "./policyService";
import { claimService as mockClaimService } from "./claimService";
import { auditService as mockAuditService } from "./auditService";
import { payoutService as mockPayoutService } from "./payoutService";

export { walletService } from "./walletService";
export { notificationService } from "./notificationService";
export { ServiceError } from "./base";

const CHAIN_POLICY_TYPES: PolicyType[] = ["health", "vehicle", "life", "property"];

function lazyChainService<T extends object>(loader: () => Promise<T>, sync: Partial<T> = {}): T {
  let pending: Promise<T> | undefined;
  const load = () => (pending ??= loader());

  return new Proxy(sync as T, {
    get(target, property, receiver) {
      if (property === "then") return undefined;
      if (Object.prototype.hasOwnProperty.call(target, property)) {
        return Reflect.get(target, property, receiver);
      }
      if (typeof property !== "string") return undefined;
      return (...args: unknown[]) =>
        load().then((service) => {
          const value = (service as Record<string, unknown>)[property];
          return typeof value === "function" ? value.apply(service, args) : value;
        });
    },
  });
}

export const userService = isChainMode()
  ? lazyChainService(() =>
      import("@/lib/chain/services/userService").then((module) => module.chainUserService),
    )
  : mockUserService;

export const policyService = isChainMode()
  ? lazyChainService(() =>
      import("@/lib/chain/services/policyService").then((module) => module.chainPolicyService),
    )
  : mockPolicyService;

export const claimService = isChainMode()
  ? lazyChainService(
      () => import("@/lib/chain/services/claimService").then((module) => module.chainClaimService),
      { policyTypes: () => [...CHAIN_POLICY_TYPES] },
    )
  : mockClaimService;

export const auditService = isChainMode()
  ? lazyChainService(() =>
      import("@/lib/chain/services/auditService").then((module) => module.chainAuditService),
    )
  : mockAuditService;

export const payoutService = isChainMode()
  ? lazyChainService(() =>
      import("@/lib/chain/services/payoutService").then((module) => module.chainPayoutService),
    )
  : mockPayoutService;
