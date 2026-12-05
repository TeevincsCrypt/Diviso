import type { Address } from "viem";
import { IdentityRegistryUpgradeable, ReputationRegistryUpgradeable } from "../generated/contracts";
import { useDiviso, useErc8004 } from "./useDiviso";
import { useRead } from "./useReads";

export interface KeeperInfo {
  agentId?: bigint;
  /** The wallet that signs keeper transactions: ERC-8004 agentWallet when registered, else VITE_KEEPER_ADDRESS. */
  wallet?: Address;
  owner?: Address;
  tokenURI?: string;
  reputation?: Reputation;
}

export interface Reputation {
  /** Feedback entries that aren't revoked. */
  count: number;
  /** Distinct client addresses. */
  clients: number;
  /** Exact average, computed here from every value (the registry's getSummary rounds down). */
  average?: number;
  entries: { client: Address; index: bigint; value: number; tag1: string; tag2: string }[];
}

/** Reads the Diviso Keeper's ERC-8004 identity + reputation. Works without ERC-8004 config (falls back to env). */
export function useKeeper() {
  const { cfg } = useDiviso();
  const erc = useErc8004();
  return useRead<KeeperInfo>(
    ["keeper", erc?.identity, erc?.reputation, erc?.keeperAgentId?.toString(), cfg.optional.keeperAddress],
    async (client) => {
      const fallback = cfg.optional.keeperAddress;
      if (!erc || erc.keeperAgentId === undefined) return { wallet: fallback };
      const id = erc.keeperAgentId;
      const I = { address: erc.identity, abi: IdentityRegistryUpgradeable.abi } as const;
      const R = { address: erc.reputation, abi: ReputationRegistryUpgradeable.abi } as const;
      const [wallet, owner, tokenURI] = await Promise.all([
        client.readContract({ ...I, functionName: "getAgentWallet", args: [id] }),
        client.readContract({ ...I, functionName: "ownerOf", args: [id] }),
        client.readContract({ ...I, functionName: "tokenURI", args: [id] }),
      ]);
      const clients = await client.readContract({ ...R, functionName: "getClients", args: [id] });
      let reputation: Reputation = { count: 0, clients: 0, entries: [] };
      if (clients.length > 0) {
        const [cs, idx, values, decimals, t1, t2] = await client.readContract({
          ...R,
          functionName: "readAllFeedback",
          args: [id, clients, "", "", false],
        });
        const entries = cs.map((c, i) => ({
          client: c,
          index: idx[i],
          value: Number(values[i]) / 10 ** decimals[i],
          tag1: t1[i],
          tag2: t2[i],
        }));
        const sum = entries.reduce((s, e) => s + e.value, 0);
        reputation = {
          count: entries.length,
          clients: new Set(entries.map((e) => e.client.toLowerCase())).size,
          average: entries.length ? sum / entries.length : undefined,
          entries,
        };
      }
      const zero = "0x0000000000000000000000000000000000000000";
      return { agentId: id, wallet: wallet !== zero ? wallet : fallback, owner, tokenURI, reputation };
    },
  );
}
