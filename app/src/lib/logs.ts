import type { AbiEvent, Address, Log, PublicClient } from "viem";
import { AEVUM } from "./chain";

/**
 * eth_getLogs over any range, split into ≤1,000-block windows (Aevum's limit), NEWEST FIRST, with low
 * concurrency and retries. Stops early once `limit` logs are collected. Throws if a window keeps failing, so the
 * UI can show "couldn't load" instead of a misleading empty list.
 * Based on getLogsChunked from qday-io/aevum-starter-kit (MIT, PQA Labs).
 */
export interface ChunkedLogsOptions {
  address: Address;
  event: AbiEvent;
  args?: Record<string, unknown>;
  fromBlock: bigint;
  toBlock?: bigint;
  /** Blocks per request, max 1,000. */
  step?: bigint;
  /** Parallel requests (keep it low on the public RPC). */
  concurrency?: number;
  retries?: number;
  /** Stop after this many logs (newest first). */
  limit?: number;
  onProgress?: (scannedBlocks: bigint, totalBlocks: bigint) => void;
  /** Injected for tests. */
  sleep?: (ms: number) => Promise<void>;
}

export interface Window {
  from: bigint;
  to: bigint;
}

/** Windows covering [from, to], newest first, each at most `step` blocks (inclusive). */
export function windowsNewestFirst(from: bigint, to: bigint, step: bigint): Window[] {
  if (step < 1n || step > AEVUM.maxLogRange) throw new Error(`step must be 1..${AEVUM.maxLogRange}`);
  const out: Window[] = [];
  for (let hi = to; hi >= from; hi -= step) {
    const lo = hi - step + 1n > from ? hi - step + 1n : from;
    out.push({ from: lo, to: hi });
    if (lo === from) break;
  }
  return out;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function getLogsNewestFirst(
  client: Pick<PublicClient, "getLogs" | "getBlockNumber">,
  o: ChunkedLogsOptions,
): Promise<Log[]> {
  const step = o.step ?? AEVUM.maxLogRange;
  const concurrency = Math.max(1, o.concurrency ?? 2);
  const retries = o.retries ?? 3;
  const sleep = o.sleep ?? defaultSleep;
  const to = o.toBlock ?? (await client.getBlockNumber());
  if (to < o.fromBlock) return [];
  const windows = windowsNewestFirst(o.fromBlock, to, step);
  const total = to - o.fromBlock + 1n;
  const out: Log[] = [];
  let scanned = 0n;

  const fetchWindow = async (w: Window): Promise<Log[]> => {
    for (let attempt = 0; ; attempt++) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const logs = await client.getLogs({ address: o.address, event: o.event, args: o.args, fromBlock: w.from, toBlock: w.to } as any);
        return (logs as Log[]).slice().sort(byNewest);
      } catch (e) {
        if (attempt >= retries) throw e;
        await sleep(300 * 2 ** attempt);
      }
    }
  };

  for (let i = 0; i < windows.length; i += concurrency) {
    const batch = windows.slice(i, i + concurrency);
    const results = await Promise.all(batch.map(fetchWindow));
    for (let j = 0; j < batch.length; j++) {
      out.push(...results[j]);
      scanned += batch[j].to - batch[j].from + 1n;
    }
    o.onProgress?.(scanned, total);
    if (o.limit !== undefined && out.length >= o.limit) return out.slice(0, o.limit);
  }
  return out;
}

function byNewest(a: Log, b: Log): number {
  const bn = (b.blockNumber ?? 0n) - (a.blockNumber ?? 0n);
  if (bn !== 0n) return bn > 0n ? 1 : -1;
  return (b.logIndex ?? 0) - (a.logIndex ?? 0);
}
