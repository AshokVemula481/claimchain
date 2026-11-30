export function createRng(seed: number) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function intBetween(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

const HEX = "0123456789abcdef";

export function randomHex(rng: () => number, length: number): string {
  let out = "";
  for (let i = 0; i < length; i += 1) out += HEX[Math.floor(rng() * 16)];
  return out;
}

export function randomTxHash(rng: () => number): string {
  return `0x${randomHex(rng, 64)}`;
}

export function randomAddress(rng: () => number): string {
  return `0x${randomHex(rng, 40)}`;
}

export function randomIpfsHash(rng: () => number): string {
  return `bafybeig${randomHex(rng, 52)}`;
}

export function daysAgo(days: number, hours = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(date.getHours() - hours);
  return date.toISOString();
}

export function addDays(iso: string, days: number): string {
  const date = new Date(iso);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

export function daysBetween(a: string, b: string): number {
  return Math.max(
    0,
    Math.round((new Date(b).getTime() - new Date(a).getTime()) / (1000 * 60 * 60 * 24)),
  );
}

export function isoDateMinusDays(days: number): string {
  return daysAgo(days).slice(0, 10);
}

export function isoDatePlusDays(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}
