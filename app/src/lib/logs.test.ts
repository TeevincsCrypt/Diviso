import { describe, expect, it, vi } from "vitest";
import { parseAbiItem, type Log } from "viem";
import { getLogsNewestFirst, windowsNewestFirst } from "./logs";

const event = parseAbiItem("event Distributed(uint256 indexed id)");
const address = "0x1111111111111111111111111111111111111111";

describe("windowsNewestFirst", () => {
  it("covers the range newest first in ≤1000-block windows", () => {
    const w = windowsNewestFirst(100n, 2600n, 1000n);
    expect(w).toEqual([
      { from: 1601n, to: 2600n },
      { from: 601n, to: 1600n },
      { from: 100n, to: 600n },
    ]);
    for (const x of w) expect(x.to - x.from + 1n <= 1000n).toBe(true);
  });
  it("single block", () => {
    expect(windowsNewestFirst(5n, 5n, 1000n)).toEqual([{ from: 5n, to: 5n }]);
  });
  it("refuses steps over Aevum's limit", () => {
    expect(() => windowsNewestFirst(0n, 10n, 1001n)).toThrow();
  });
});

function fakeClient(logsAt: bigint[], failFirst = 0) {
  let calls = 0;
  const getLogs = vi.fn(async ({ fromBlock, toBlock }: { fromBlock: bigint; toBlock: bigint }) => {
    calls++;
    if (calls <= failFirst) throw new Error("rate limited");
    if (toBlock - fromBlock + 1n > 1000n) throw new Error("block range too large, max range: 1000");
    return logsAt.filter((b) => b >= fromBlock && b <= toBlock).map((b) => ({ blockNumber: b, logIndex: 0 }) as unknown as Log);
  });
  return { getLogs, getBlockNumber: vi.fn(async () => 5000n) };
}

describe("getLogsNewestFirst", () => {
  it("returns logs newest first and never asks for more than 1000 blocks", async () => {
    const c = fakeClient([10n, 1500n, 4999n, 3000n]);
    const logs = await getLogsNewestFirst(c as never, { address, event, fromBlock: 0n, sleep: async () => {} });
    expect(logs.map((l) => l.blockNumber)).toEqual([4999n, 3000n, 1500n, 10n]);
    expect(c.getLogs).toHaveBeenCalledTimes(6);
  });
  it("stops early at the limit", async () => {
    const c = fakeClient([4999n, 4998n, 10n]);
    const logs = await getLogsNewestFirst(c as never, { address, event, fromBlock: 0n, limit: 2, concurrency: 1, sleep: async () => {} });
    expect(logs).toHaveLength(2);
    expect(c.getLogs).toHaveBeenCalledTimes(1);
  });
  it("retries a failing window", async () => {
    const c = fakeClient([4500n], 2);
    const logs = await getLogsNewestFirst(c as never, { address, event, fromBlock: 4001n, sleep: async () => {} });
    expect(logs).toHaveLength(1);
  });
  it("throws (does not return an empty list) when the RPC keeps failing", async () => {
    const c = fakeClient([4500n], 99);
    await expect(
      getLogsNewestFirst(c as never, { address, event, fromBlock: 4001n, retries: 2, sleep: async () => {} }),
    ).rejects.toThrow(/rate limited/);
  });
  it("empty range", async () => {
    const c = fakeClient([]);
    expect(await getLogsNewestFirst(c as never, { address, event, fromBlock: 6000n, sleep: async () => {} })).toEqual([]);
  });
});
