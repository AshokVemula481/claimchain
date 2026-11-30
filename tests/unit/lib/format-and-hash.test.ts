import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatDurationDays,
  formatNumber,
  formatPercent,
  initials,
  truncateAddress,
  truncateHash,
} from "@/lib/format";
import { pseudoHash, pseudoHex, pseudoIpfsHash } from "@/lib/hash";

describe("format", () => {
  it("formats currency and numbers", () => {
    expect(formatCurrency(1250)).toBe("$1,250");
    expect(formatCurrency(1250.5)).toBe("$1,250.5");
    expect(formatCurrency(1_250_000, "USD", { compact: true })).toMatch(/^\$1\.\dM$/);
    expect(formatNumber(12_345)).toBe("12,345");
    expect(formatPercent(87.5, 1)).toBe("87.5%");
  });

  it("formats dates and handles invalid values", () => {
    const date = "2026-01-10T12:00:00.000Z";
    expect(formatDate(date, "long")).toContain("2026");
    expect(formatDate(date, "short")).toContain("Jan");
    expect(formatDateTime(date)).toContain("2026");
    expect(formatDate("not-a-date")).toBe("—");
    expect(formatDateTime("not-a-date")).toBe("—");
  });

  it("truncates addresses and hashes", () => {
    const address = "0x71C4b2F8a9E1d3C5B0f7A2e6D8c419B3a5F09A3f";
    expect(truncateAddress(address)).toBe("0x71C4…9A3f");
    expect(truncateAddress(address, 8, 6)).toBe("0x71C4b2…F09A3f");
    expect(truncateAddress("short", 6, 4)).toBe("short");
    expect(truncateAddress("")).toBe("—");
    expect(truncateHash("bafybeigabcdefghijklmnopqrstuvwxyz", 8, 6)).toBe("bafybeig…uvwxyz");
  });

  it("formats bytes, duration and initials", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatDurationDays(0.5)).toBe("< 1 day");
    expect(formatDurationDays(1)).toBe("1 day");
    expect(formatDurationDays(5)).toBe("5 days");
    expect(initials("Amara Okafor")).toBe("AO");
    expect(initials("  dr  helena  voss ")).toBe("DH");
  });
});

describe("hash", () => {
  it("generates lowercase hex values of the requested length", () => {
    expect(pseudoHex(12)).toMatch(/^[0-9a-f]{12}$/);
    expect(pseudoHash()).toMatch(/^0x[0-9a-f]{64}$/);
    expect(pseudoIpfsHash()).toMatch(/^bafybeig[0-9a-f]{52}$/);
  });

  it("produces distinct pseudo hashes", () => {
    const values = new Set(Array.from({ length: 20 }, () => pseudoHash()));
    expect(values.size).toBe(20);
  });
});
