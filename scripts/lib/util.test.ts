import { describe, expect, it } from "bun:test";
import { redact, scrub } from "./util";
import { codeMatches, maskImmutables } from "./code";

const KEY = "0x" + "1f".repeat(32);

describe("scrub", () => {
  it("removes the secret with or without 0x, and keeps other hashes", () => {
    const tx = "0x" + "ab".repeat(32);
    const s = scrub(`failed with ${KEY} / ${KEY.slice(2)} tx ${tx}`, [KEY]);
    expect(s).not.toContain(KEY.slice(2));
    expect(s).toContain(tx);
  });
  it("redacts env assignments and URL credentials", () => {
    expect(redact("KEEPER_PRIVATE_KEY=abc")).toBe("KEEPER_PRIVATE_KEY=[redacted]");
    expect(redact("https://user:pw@rpc.example/x?apikey=zzz")).toBe("https://[redacted]@rpc.example/x?apikey=[redacted]");
  });
});

describe("codeMatches", () => {
  it("ignores immutables only", () => {
    const refs = { "1": [{ start: 1, length: 2 }] };
    expect(maskImmutables("0xaabbccdd", refs)).toBe("0xaa0000dd");
    expect(codeMatches("0xaa1234dd", "0xaa0000dd", refs)).toBe(true);
    expect(codeMatches("0xab1234dd", "0xaa0000dd", refs)).toBe(false);
    expect(codeMatches("0x", "0xaa0000dd", refs)).toBe(false);
  });
});
