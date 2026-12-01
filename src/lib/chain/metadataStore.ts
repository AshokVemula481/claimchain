import type { Provider } from "ethers";

const STORAGE_PREFIX = "claimchain:chain-metadata";
const VERSION = 1;

type MetadataRecord = Record<string, unknown>;

interface MetadataEnvelope {
  version: number;
  chainId: number;
  deploymentId: string;
  updatedAt: string;
  records: Record<string, Record<string, MetadataRecord>>;
}

export interface MetadataStore {
  chainId: number;
  deploymentId: string;
  key: string;
  get<T extends MetadataRecord>(scope: string, id: string, defaults: T): T;
  set(scope: string, id: string, value: MetadataRecord): void;
}

function storage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export async function getDeploymentId(provider: Provider): Promise<string> {
  const firstBlock = await provider.getBlock(1);
  if (firstBlock?.hash) return firstBlock.hash;
  const latest = await provider.getBlock("latest");
  return latest?.hash ?? "unknown-deployment";
}

function emptyEnvelope(chainId: number, deploymentId: string): MetadataEnvelope {
  return {
    version: VERSION,
    chainId,
    deploymentId,
    updatedAt: new Date().toISOString(),
    records: {},
  };
}

function storageKey(chainId: number, deploymentId: string): string {
  return `${STORAGE_PREFIX}:${chainId}:${deploymentId}`;
}

function clearOtherDeployments(store: Storage, chainId: number, keepKey: string): void {
  const prefix = `${STORAGE_PREFIX}:${chainId}:`;
  const stale: string[] = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key?.startsWith(prefix) && key !== keepKey) stale.push(key);
  }
  stale.forEach((key) => store.removeItem(key));
}

function parseEnvelope(
  raw: string | null,
  chainId: number,
  deploymentId: string,
): MetadataEnvelope {
  if (!raw) return emptyEnvelope(chainId, deploymentId);
  try {
    const parsed = JSON.parse(raw) as Partial<MetadataEnvelope> | null;
    if (
      parsed?.version === VERSION &&
      parsed.chainId === chainId &&
      parsed.deploymentId === deploymentId &&
      parsed.records &&
      typeof parsed.records === "object"
    ) {
      return parsed as MetadataEnvelope;
    }
  } catch {
    // Corrupt local metadata is replaced below.
  }
  return emptyEnvelope(chainId, deploymentId);
}

export async function openMetadataStore(
  provider: Provider,
  chainId: number,
): Promise<MetadataStore> {
  const deploymentId = await getDeploymentId(provider);
  const key = storageKey(chainId, deploymentId);
  const store = storage();
  let envelope: MetadataEnvelope;

  if (store) {
    clearOtherDeployments(store, chainId, key);
    envelope = parseEnvelope(store.getItem(key), chainId, deploymentId);
  } else {
    envelope = emptyEnvelope(chainId, deploymentId);
  }

  const persist = () => {
    if (!store) return;
    try {
      envelope.updatedAt = new Date().toISOString();
      store.setItem(key, JSON.stringify(envelope));
    } catch {
      // Storage may be disabled or full; the in-memory copy still works.
    }
  };

  persist();

  return {
    chainId,
    deploymentId,
    key,
    get<T extends MetadataRecord>(scope: string, id: string, defaults: T): T {
      const existing = envelope.records[scope]?.[id];
      const merged = { ...defaults, ...(existing ?? {}) } as T;
      if (!existing) {
        envelope.records[scope] = envelope.records[scope] ?? {};
        envelope.records[scope][id] = merged;
        persist();
      }
      return merged;
    },
    set(scope: string, id: string, value: MetadataRecord): void {
      envelope.records[scope] = envelope.records[scope] ?? {};
      envelope.records[scope][id] = { ...(envelope.records[scope][id] ?? {}), ...value };
      persist();
    },
  };
}
