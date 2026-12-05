import { keccak256, type Hex } from "viem";

/**
 * Compares deployed runtime code with the compiled artifact. Immutable values (e.g. the token address) are
 * written into the code at deploy time, so those byte ranges are zeroed on both sides before comparing.
 * Mirrored in scripts/lib/code.ts for verify-txs.
 */
export function maskImmutables(code: Hex, refs: Record<string, { start: number; length: number }[]>): Hex {
  const bytes = code.slice(2).split("");
  for (const ranges of Object.values(refs))
    for (const { start, length } of ranges) for (let i = start * 2; i < (start + length) * 2; i++) bytes[i] = "0";
  return `0x${bytes.join("")}`;
}

export interface CodeMatch {
  matches: boolean;
  deployedSize: number;
  expectedSize: number;
  deployedHash: Hex;
  maskedHash: Hex;
}

export function compareRuntimeCode(
  deployed: Hex | undefined,
  expected: Hex,
  refs: Record<string, { start: number; length: number }[]>,
): CodeMatch {
  const d = deployed && deployed !== "0x" ? deployed.toLowerCase() as Hex : ("0x" as Hex);
  const masked = maskImmutables(d, refs);
  const want = maskImmutables(expected.toLowerCase() as Hex, refs);
  return {
    matches: d.length === expected.length && masked === want,
    deployedSize: (d.length - 2) / 2,
    expectedSize: (expected.length - 2) / 2,
    deployedHash: keccak256(d),
    maskedHash: keccak256(masked),
  };
}
