import { keccak256, type Hex } from "viem";

/** Mirror of app/src/lib/code.ts: compare runtime code with an artifact, immutables masked. */
export type ImmutableRefs = Record<string, { start: number; length: number }[]>;

export function maskImmutables(code: Hex, refs: ImmutableRefs): Hex {
  const bytes = code.slice(2).split("");
  for (const ranges of Object.values(refs))
    for (const { start, length } of ranges) for (let i = start * 2; i < (start + length) * 2; i++) bytes[i] = "0";
  return `0x${bytes.join("")}`;
}

export function codeMatches(deployed: Hex | undefined, expected: Hex, refs: ImmutableRefs): boolean {
  if (!deployed || deployed === "0x") return false;
  const d = deployed.toLowerCase() as Hex;
  const e = expected.toLowerCase() as Hex;
  return d.length === e.length && maskImmutables(d, refs) === maskImmutables(e, refs);
}

export function codeHash(code: Hex): Hex {
  return keccak256(code);
}
