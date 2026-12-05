import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bpsToPercent, evenBps, parseAmount, percentToBps, splitAmounts, validateSplit } from "./allocation";

const A = "0x00000000000000000000000000000000000a11ce";
const B = "0x0000000000000000000000000000000000000b0b";
const C = "0x00000000000000000000000000000000000ca401";

describe("splitAmounts (mirror of DivisoAllocation.amounts)", () => {
  it("gives the remainder to the last recipient", () => {
    expect(splitAmounts(10n, [3333, 3333, 3334])).toEqual([3n, 3n, 4n]);
    expect(splitAmounts(1_000_001n, [5000, 2500, 2500])).toEqual([500_000n, 250_000n, 250_001n]);
    expect(splitAmounts(7n, evenBps(3))).toEqual([2n, 2n, 3n]);
  });

  it("matches 300 vectors computed by the deployed contract code (DivisoDistributor.previewAmounts)", () => {
    const text = readFileSync(join(__dirname, "__fixtures__", "allocation-vectors.txt"), "utf8");
    const lines = text.split("\n").filter((l) => l && !l.startsWith("#"));
    expect(lines.length).toBe(300);
    for (const line of lines) {
      const [total, bps, amounts] = line.split(";");
      const got = splitAmounts(BigInt(total), bps.split(",").map(Number));
      expect(got).toEqual(amounts.split(",").map(BigInt));
      expect(got.reduce((s, a) => s + a, 0n)).toBe(BigInt(total));
    }
  });

  it("always sums to the total for random inputs up to 2^96", () => {
    let seed = 12345;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31);
    for (let k = 0; k < 2000; k++) {
      const n = 1 + (rnd() % 50);
      const w = Array.from({ length: n }, () => 1 + (rnd() % 1000));
      const sw = w.reduce((s, x) => s + x, 0);
      const bps = w.map((x) => Math.max(1, Math.floor((x * 10_000) / sw)));
      bps[n - 1] += 10_000 - bps.reduce((s, x) => s + x, 0);
      if (bps[n - 1] <= 0) continue;
      const total = (BigInt(rnd()) << 65n) + BigInt(rnd());
      const a = splitAmounts(total, bps);
      expect(a.reduce((s, x) => s + x, 0n)).toBe(total);
      a.slice(0, -1).forEach((x, i) => expect(x).toBe((total * BigInt(bps[i])) / 10_000n));
      expect(a[n - 1] - (total * BigInt(bps[n - 1])) / 10_000n < BigInt(n)).toBe(true);
    }
  });
});

describe("evenBps / percent parsing", () => {
  it("evenBps sums to 10000", () => {
    for (let n = 1; n <= 50; n++) expect(evenBps(n).reduce((s, b) => s + b, 0)).toBe(10_000);
    expect(evenBps(3)).toEqual([3333, 3333, 3334]);
  });
  it("parses percentages without floats", () => {
    expect(percentToBps("12.5")).toBe(1250);
    expect(percentToBps("33.33")).toBe(3333);
    expect(percentToBps("100")).toBe(10_000);
    expect(percentToBps("0.01")).toBe(1);
    expect(percentToBps("0.001")).toBeUndefined();
    expect(percentToBps("100.01")).toBeUndefined();
    expect(percentToBps("-1")).toBeUndefined();
    expect(percentToBps("abc")).toBeUndefined();
    expect(bpsToPercent(1250)).toBe("12.5");
    expect(bpsToPercent(1205)).toBe("12.05");
    expect(bpsToPercent(10_000)).toBe("100");
  });
  it("parses amounts with parseUnits (6 decimals)", () => {
    expect(parseAmount("1,250.50")).toBe(1_250_500_000n);
    expect(parseAmount("0.000001")).toBe(1n);
    expect(parseAmount("0.0000001")).toBeUndefined();
    expect(parseAmount("1e6")).toBeUndefined();
    expect(parseAmount("")).toBeUndefined();
    // a float would get this wrong: 0.1 + 0.2
    expect(parseAmount("0.3")).toBe(300_000n);
  });
});

describe("validateSplit (same rules as the contract)", () => {
  const rows = (...r: [string, string][]) => r.map(([address, percent]) => ({ address, percent }));

  it("accepts a valid split and computes exact amounts", () => {
    const v = validateSplit("Payroll", rows([A, "50"], [B, "30"], [C, "20"]), "100");
    expect(v.ok).toBe(true);
    if (v.ok) expect(v.value.amounts).toEqual([50_000_000n, 30_000_000n, 20_000_000n]);
  });
  it("rejects each contract rule", () => {
    const msgs = (v: ReturnType<typeof validateSplit>) => (v.ok ? [] : v.issues.map((i) => i.message).join(" | "));
    expect(msgs(validateSplit("", rows([A, "100"]), "1"))).toMatch(/name/i);
    expect(msgs(validateSplit("x".repeat(65), rows([A, "100"]), "1"))).toMatch(/too long/);
    expect(msgs(validateSplit("ok", [], "1"))).toMatch(/at least one/);
    expect(msgs(validateSplit("ok", rows([A, "50"], [A, "50"]), "1"))).toMatch(/Same address/);
    expect(msgs(validateSplit("ok", rows(["0x0000000000000000000000000000000000000000", "100"]), "1"))).toMatch(/zero address/);
    expect(msgs(validateSplit("ok", rows([A, "50"], [B, "40"]), "1"))).toMatch(/exactly 100%/);
    expect(msgs(validateSplit("ok", rows([A, "0"], [B, "100"]), "1"))).toMatch(/more than 0%/);
    expect(msgs(validateSplit("ok", rows([A, "100"]), "0"))).toMatch(/more than 0/);
    expect(msgs(validateSplit("ok", rows([A, "33.33"], [B, "33.33"], [C, "33.34"]), "0.000002"))).toMatch(/round to 0/);
    expect(msgs(validateSplit("ok", rows(["0xnope", "100"]), "1"))).toMatch(/valid 0x/);
    expect(msgs(validateSplit("ok", rows([A, "100"]), "1", [{ address: A, reason: "That's the token contract." }]))).toMatch(/token contract/);
    const many = Array.from({ length: 51 }, (_, i) => ({ address: `0x${(i + 1).toString(16).padStart(40, "0")}`, percent: "1" }));
    expect(msgs(validateSplit("ok", many, "1"))).toMatch(/At most 50/);
  });
  it("counts name length in UTF-8 bytes like Solidity", () => {
    const v = validateSplit("é".repeat(33), rows([A, "100"]), "1"); // 66 bytes
    expect(v.ok).toBe(false);
  });
});
