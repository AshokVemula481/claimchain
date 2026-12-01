export const USDC_DECIMALS = 6;
export const USDC_BASE = 10 ** USDC_DECIMALS;

export type NumericInput = number | string | bigint;

function toBigInt(value: NumericInput): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return BigInt(0);
    return BigInt(Math.trunc(value));
  }
  const trimmed = value.trim();
  return trimmed ? BigInt(trimmed) : BigInt(0);
}

export function usdcToDollars(value: NumericInput): number {
  return Number(toBigInt(value)) / USDC_BASE;
}

export function dollarsToUsdc(value: number): bigint {
  if (!Number.isFinite(value)) return BigInt(0);
  return BigInt(Math.round(value * USDC_BASE));
}

export function formatUsdc(value: NumericInput): string {
  const dollars = usdcToDollars(value);
  return dollars.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function secondsToMs(value: NumericInput): number {
  return Number(toBigInt(value)) * 1000;
}

export function msToSeconds(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.floor(value / 1000);
}

export function secondsToDate(value: NumericInput): Date {
  return new Date(secondsToMs(value));
}

export function secondsToIso(value: NumericInput): string {
  return secondsToDate(value).toISOString();
}

export function dateToSeconds(value: Date | string | number): number {
  const date = value instanceof Date ? value : new Date(value);
  const time = date.getTime();
  return Number.isFinite(time) ? Math.floor(time / 1000) : 0;
}

export function isoToSeconds(value: string): number {
  return dateToSeconds(value);
}
