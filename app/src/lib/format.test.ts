import { describe, expect, it } from "vitest";
import { formatDateTime, formatToken, sameAddr } from "./format";

describe("format", () => {
  it("formats dates with and without a zone (no Intl option clash)", () => {
    expect(() => formatDateTime(1_765_000_000)).not.toThrow();
    expect(formatDateTime(1_765_000_000n, false)).toMatch(/2025/);
    expect(formatDateTime(1_765_000_000)).toMatch(/2025/);
  });
  it("formats token amounts exactly", () => {
    expect(formatToken(1_234_567_890n)).toBe("1,234.56789");
    expect(formatToken(1n)).toBe("0.000001");
    expect(formatToken(0n)).toBe("0");
  });
  it("compares addresses case-insensitively", () => {
    expect(sameAddr("0xAbC", "0xabc")).toBe(true);
    expect(sameAddr(undefined, "0xabc")).toBe(false);
  });
});
