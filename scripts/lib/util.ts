import { defineChain, getAddress, isAddress, type Address, type Chain } from "viem";
import contracts from "../generated/contracts.json" with { type: "json" };

export const ARTIFACTS = contracts as unknown as Record<
  string,
  { abi: readonly unknown[]; deployedBytecode: `0x${string}`; immutableReferences: Record<string, { start: number; length: number }[]>; bytecodeHash: string; compiler: string }
>;

export const AEVUM_TESTNET_ID = 44005;
export const DEFAULT_RPC = "https://rpc-test.qday.info";
export const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11" as const;

/** Removes env-style key assignments and URL credentials before printing. Tx hashes (also 32 bytes) stay. */
export function redact(text: string): string {
  return text
    .replace(/(KEEPER_PRIVATE_KEY\s*[=:]\s*)\S+/gi, "$1[redacted]")
    .replace(/(https?:\/\/)[^\s/@]+@/g, "$1[redacted]@")
    .replace(/([?&](?:key|apikey|api_key|token)=)[^&\s]+/gi, "$1[redacted]");
}

/** redact() plus removal of the actual secret values wherever they appear (with or without 0x). */
export function scrub(text: string, secrets: (string | undefined)[]): string {
  let out = redact(text);
  for (const s of secrets) {
    if (!s) continue;
    const bare = s.replace(/^0x/, "");
    if (bare.length >= 8) out = out.split(bare).join("[redacted]");
  }
  return out;
}

export function requireAddress(name: string, value: string | undefined): Address {
  const v = value?.trim();
  if (!v) throw new Error(`${name} is not set`);
  if (!isAddress(v, { strict: false })) throw new Error(`${name} is not a valid 0x address`);
  return getAddress(v);
}

export function makeChain(id: number, rpc: string): Chain {
  return defineChain({
    id,
    name: id === AEVUM_TESTNET_ID ? "QDay Aevum Testnet" : `chain ${id}`,
    nativeCurrency: { name: "Test QDAY", symbol: "tQDAY", decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
    blockExplorers: id === AEVUM_TESTNET_ID ? { default: { name: "Aevum Explorer", url: "https://explorer-test.qday.info" } } : undefined,
  });
}

export function explorerTx(chainId: number, hash: string): string {
  return chainId === AEVUM_TESTNET_ID ? `https://explorer-test.qday.info/tx/${hash}` : hash;
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
