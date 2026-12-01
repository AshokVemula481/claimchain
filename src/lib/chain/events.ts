import type { Contract, EventLog, Provider } from "ethers";

export interface BoundedFilterOptions {
  fromBlock?: number;
  toBlock?: number | "latest";
  maxBlockRange?: number;
  chunkSize?: number;
}

const DEFAULT_MAX_RANGE = 50_000;
const DEFAULT_CHUNK_SIZE = 10_000;

export async function queryFilterBounded(
  contract: Contract,
  eventName: string,
  provider: Provider,
  options: BoundedFilterOptions = {},
): Promise<EventLog[]> {
  const latest = await provider.getBlockNumber();
  const requestedTo =
    options.toBlock === undefined || options.toBlock === "latest" ? latest : options.toBlock;
  const to = Math.min(Math.max(requestedTo, 0), latest);
  const maxRange = Math.max(options.maxBlockRange ?? DEFAULT_MAX_RANGE, 1);
  const from = Math.max(options.fromBlock ?? 0, to - maxRange, 0);
  const chunkSize = Math.max(options.chunkSize ?? DEFAULT_CHUNK_SIZE, 1);
  const events: EventLog[] = [];

  for (let start = from; start <= to; start += chunkSize) {
    const end = Math.min(start + chunkSize - 1, to);
    const page = await contract.queryFilter(eventName, start, end);
    events.push(...(page as EventLog[]));
  }

  return events.sort((a, b) => {
    if (a.blockNumber === b.blockNumber) return a.index - b.index;
    return a.blockNumber - b.blockNumber;
  });
}
