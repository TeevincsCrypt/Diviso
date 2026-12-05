#!/usr/bin/env node
// Based on qday-io/aevum-starter-kit tools/check-shanghai.mjs (MIT, (c) 2026 PQA Labs).
// Changes for Diviso: (1) also fails if any artifact was not compiled with evmVersion "shanghai";
// (2) only reports opcodes in REACHABLE code. The original linear sweep misreads the data section that
// via-IR appends after the code (e.g. 32-byte storage-slot constants in the ERC-8004 registries) as opcodes.
//
// Fails if any contract compiled from contracts/src uses an opcode Aevum (Shanghai EVM) doesn't have.
// Usage: node tools/check-shanghai.mjs [contracts/out]
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const CANCUN_ONLY = { 0x49: "BLOBHASH", 0x4a: "BLOBBASEFEE", 0x5c: "TLOAD", 0x5d: "TSTORE", 0x5e: "MCOPY" };
const JUMPDEST = 0x5b;
const JUMP = 0x56;
const JUMPI = 0x57;
// Opcodes that end a basic block with no fall-through.
const HALTS = new Set([0x00 /*STOP*/, 0xf3 /*RETURN*/, 0xfd /*REVERT*/, 0xfe /*INVALID*/, 0xff /*SELFDESTRUCT*/, JUMP]);
const outDir = process.argv[2] ?? "contracts/out";

function* artifacts(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* artifacts(p);
    else if (name.endsWith(".json")) yield p;
  }
}

function codeEnd(code) {
  // Trailing CBOR metadata: its length is in the last two bytes.
  const metaLen = code.length >= 2 ? code.readUInt16BE(code.length - 2) + 2 : 0;
  return metaLen < code.length ? code.length - metaLen : code.length;
}

/** Linear sweep (the starter kit's original check). Over-reports: data bytes look like opcodes. */
export function findBadLinear(code) {
  const end = codeEnd(code);
  const bad = [];
  for (let i = 0; i < end; i++) {
    const op = code[i];
    if (CANCUN_ONLY[op]) bad.push(i);
    if (op >= 0x60 && op <= 0x7f) i += op - 0x5f;
  }
  return bad;
}

/**
 * Reachability analysis: start at pc 0, follow fall-through, and treat a JUMPDEST as an entry point when its
 * offset is pushed as a constant somewhere in reachable code (how solc encodes jump targets, including via-IR
 * return addresses). Iterates to a fixpoint. Returns offsets of Cancun-only opcodes in reachable code.
 */
export function findBadReachable(code) {
  const end = codeEnd(code);
  // Valid instruction starts (not inside PUSH data), as the EVM's own jumpdest analysis does.
  const isInstr = new Uint8Array(end);
  for (let i = 0; i < end; i++) {
    isInstr[i] = 1;
    const op = code[i];
    if (op >= 0x60 && op <= 0x7f) i += op - 0x5f;
  }
  const visited = new Uint8Array(end);
  const pushed = new Set();
  const queue = [0];
  const bad = new Set();
  const enqueueTargets = () => {
    for (const t of pushed) {
      if (t < end && isInstr[t] && code[t] === JUMPDEST && !visited[t]) queue.push(t);
    }
  };
  for (;;) {
    while (queue.length) {
      let pc = queue.pop();
      while (pc < end && !visited[pc]) {
        visited[pc] = 1;
        const op = code[pc];
        if (CANCUN_ONLY[op]) bad.add(pc);
        if (op >= 0x60 && op <= 0x7f) {
          const n = op - 0x5f;
          let v = 0;
          for (let k = 1; k <= n && k <= 4; k++) v = v * 256 + (code[pc + k] ?? 0);
          if (n <= 4) pushed.add(v);
          pc += n + 1;
          continue;
        }
        if (HALTS.has(op)) break;
        pc += 1; // JUMPI and everything else fall through
      }
    }
    const before = queue.length;
    enqueueTargets();
    if (queue.length === before) break;
  }
  return [...bad].sort((a, b) => a - b);
}

let checked = 0;
let failed = 0;
let ignored = 0;
for (const file of artifacts(outDir)) {
  const a = JSON.parse(readFileSync(file, "utf8"));
  const source = Object.keys(a.metadata?.settings?.compilationTarget ?? {})[0] ?? "";
  if (!source.startsWith("src/")) continue; // only our contracts, not forge-std/test helpers
  const evmVersion = a.metadata?.settings?.evmVersion;
  if (evmVersion !== "shanghai") {
    failed++;
    console.error(`✗ ${source}: compiled for evmVersion "${evmVersion}", expected "shanghai"`);
  }
  for (const [kind, hex] of [["runtime", a.deployedBytecode?.object], ["creation", a.bytecode?.object]]) {
    if (!hex || hex === "0x") continue;
    checked++;
    const code = Buffer.from(hex.replace(/^0x/, ""), "hex");
    const bad = findBadReachable(code);
    const linear = findBadLinear(code);
    ignored += linear.length - bad.length;
    if (bad.length) {
      failed++;
      console.error(`✗ ${source} (${kind}): ${bad.map((i) => `${CANCUN_ONLY[code[i]]} at byte ${i}`).join(", ")}`);
    }
  }
}
if (checked === 0) {
  console.error(`No artifacts from src/ found in ${outDir}. Run \`forge build\` first.`);
  process.exit(1);
}
if (failed) {
  console.error("\nThese opcodes don't exist on Aevum. Set evm_version = \"shanghai\" in foundry.toml.");
  process.exit(1);
}
console.log(
  `✓ ${checked} bytecode blobs checked: Shanghai-safe (all compiled for shanghai; ` +
    `${ignored} Cancun-looking byte(s) found only in unreachable data sections).`,
);
