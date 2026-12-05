import { useQuery } from "@tanstack/react-query";
import type { Abi, Address, PublicClient } from "viem";
import { useDiviso } from "./useDiviso";

export interface Call {
  address: Address;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
}

/** Batched view calls: Multicall3 when the chain has it (Aevum + fork), plain parallel calls otherwise. */
export async function readMany<T = unknown>(client: PublicClient, calls: Call[]): Promise<T[]> {
  if (calls.length === 0) return [];
  if (client.chain?.contracts?.multicall3) {
    const out: T[] = [];
    for (let i = 0; i < calls.length; i += 100) {
      const res = await client.multicall({ contracts: calls.slice(i, i + 100) as never, allowFailure: false });
      out.push(...(res as T[]));
    }
    return out;
  }
  return Promise.all(calls.map((c) => client.readContract(c as never) as Promise<T>));
}

export function useRead<T>(key: unknown[], fn: (client: PublicClient) => Promise<T>, opts: { enabled?: boolean; refetchInterval?: number } = {}) {
  const { client, chain } = useDiviso();
  return useQuery({
    queryKey: [chain.id, ...key],
    queryFn: () => fn(client),
    enabled: opts.enabled ?? true,
    refetchInterval: opts.refetchInterval,
    retry: 2,
  });
}
