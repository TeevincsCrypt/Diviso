import { defineChain, type Chain } from "viem";
import { AEVUM_FORK_ID, AEVUM_TESTNET_ID, type NetworkConfig } from "./config";

/** Values from qday-io/aevum-starter-kit packages/aevum/src/chain.ts, re-verified against the live RPC. */
export const AEVUM = {
  name: "QDay Aevum Testnet",
  explorer: "https://explorer-test.qday.info",
  faucet: "https://faucet.qday.info",
  discord: "https://discord.gg/bYPhjmrSfK",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11",
  /** eth_getLogs accepts at most this many blocks per call on Aevum. */
  maxLogRange: 1000n,
} as const;

/** Builds the viem chain from env. Explorer links only exist on the real testnet. */
export function makeChain(n: NetworkConfig): Chain {
  const isTestnet = n.chainId === AEVUM_TESTNET_ID;
  return defineChain({
    id: n.chainId,
    name: isTestnet ? AEVUM.name : n.chainId === AEVUM_FORK_ID ? "Aevum fork (local)" : "Local anvil",
    nativeCurrency: isTestnet || n.chainId === AEVUM_FORK_ID
      ? { name: "Test QDAY", symbol: "tQDAY", decimals: 18 }
      : { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [n.rpcUrl] } },
    blockExplorers: isTestnet ? { default: { name: "Aevum Explorer", url: AEVUM.explorer } } : undefined,
    contracts: isTestnet || n.chainId === AEVUM_FORK_ID ? { multicall3: { address: AEVUM.multicall3 } } : undefined,
    testnet: true,
  });
}

export function explorerTx(chain: Chain, hash: string): string | undefined {
  const base = chain.blockExplorers?.default.url;
  return base ? `${base}/tx/${hash}` : undefined;
}

export function explorerAddress(chain: Chain, address: string): string | undefined {
  const base = chain.blockExplorers?.default.url;
  return base ? `${base}/address/${address}` : undefined;
}

export function explorerBlock(chain: Chain, block: bigint | number): string | undefined {
  const base = chain.blockExplorers?.default.url;
  return base ? `${base}/block/${block}` : undefined;
}

/** ERC-8004 agent registry id, e.g. eip155:44005:0x… */
export function agentRegistryId(chainId: number, identity: string): string {
  return `eip155:${chainId}:${identity}`;
}
