/**
 * Shared helpers for the mock service layer.
 *
 * Every service returns a Promise and simulates network latency so the UI can
 * exercise real loading states. When swapping in a real backend, replace the
 * body of each service function with a `fetch()` call — the signatures are
 * designed to stay identical.
 */

export class ServiceError extends Error {
  code: string;
  constructor(message: string, code = "SERVICE_ERROR") {
    super(message);
    this.name = "ServiceError";
    this.code = code;
  }
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function respond<T>(
  producer: () => T | Promise<T>,
  options: { min?: number; max?: number } = {},
): Promise<Awaited<T>> {
  const min = options.min ?? 180;
  const max = options.max ?? 520;
  const latency = Math.round(min + Math.random() * (max - min));
  await delay(latency);
  return (await producer()) as Awaited<T>;
}

let counter = 1000;
export function mockId(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}${counter.toString(36)}`;
}
