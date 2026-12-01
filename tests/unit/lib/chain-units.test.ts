import { describe, expect, it } from "vitest";
import {
  USDC_BASE,
  USDC_DECIMALS,
  dateToSeconds,
  dollarsToUsdc,
  formatUsdc,
  isoToSeconds,
  msToSeconds,
  secondsToDate,
  secondsToIso,
  secondsToMs,
  usdcToDollars,
} from "@/lib/chain/units";
import { chainCall, mapChainError } from "@/lib/chain/errors";
import { ServiceError } from "@/services/base";

describe("chain units", () => {
  it("converts USDC base units to dollars and back", () => {
    expect(USDC_DECIMALS).toBe(6);
    expect(USDC_BASE).toBe(1_000_000);
    expect(usdcToDollars(BigInt(1_250_000))).toBe(1.25);
    expect(usdcToDollars("2500000")).toBe(2.5);
    expect(dollarsToUsdc(12.34)).toBe(BigInt(12_340_000));
    expect(dollarsToUsdc(Number.NaN)).toBe(BigInt(0));
    expect(formatUsdc(BigInt(1_250_000))).toBe("1.25");
  });

  it("converts seconds, milliseconds and ISO timestamps", () => {
    const timestamp = 1_767_225_600;
    expect(secondsToMs(timestamp)).toBe(1_767_225_600_000);
    expect(msToSeconds(1_767_225_600_999)).toBe(1_767_225_600);
    expect(secondsToDate(timestamp).toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(secondsToIso(timestamp)).toBe("2026-01-01T00:00:00.000Z");
    expect(dateToSeconds("2026-01-01T00:00:00.000Z")).toBe(timestamp);
    expect(isoToSeconds("2026-01-01T00:00:00.000Z")).toBe(timestamp);
  });
});

describe("chain error mapping", () => {
  it("maps known custom errors to friendly service errors", () => {
    const notFound = mapChainError({ errorName: "PolicyNotFound" });
    expect(notFound).toBeInstanceOf(ServiceError);
    expect(notFound.code).toBe("NOT_FOUND");
    expect(notFound.message).toContain("policy");

    const embedded = mapChainError(new Error("execution reverted: DuplicateDocument"));
    expect(embedded.code).toBe("DUPLICATE_DOCUMENT");
    expect(embedded.message).toContain("already been attached");
  });

  it("maps network failures and preserves service errors", () => {
    const network = mapChainError(new Error("connect ECONNREFUSED 127.0.0.1:8545"));
    expect(network.code).toBe("NETWORK_ERROR");
    expect(network.message).toContain("npm run chain:up");

    const original = new ServiceError("Already friendly", "CONFIG_ERROR");
    expect(mapChainError(original)).toBe(original);
  });

  it("wraps rejected chain calls", async () => {
    await expect(
      chainCall(async () => {
        throw new Error("execution reverted: InsufficientVaultLiquidity");
      }),
    ).rejects.toMatchObject({
      name: "ServiceError",
      code: "INSUFFICIENT_FUNDS",
    });
  });
});
