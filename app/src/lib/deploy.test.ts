import { describe, expect, it } from "vitest";
import { envLines } from "./deploy";
import { parseConfig } from "./config";
import { parseBook } from "./storage";

const T = "0x456569838f1d43009A91ebA4263147Afd7233483";
const D = "0x1111111111111111111111111111111111111111";
const S = "0x2222222222222222222222222222222222222222";
const I = "0x3333333333333333333333333333333333333333";
const R = "0x4444444444444444444444444444444444444444";
const tx = `0x${"ab".repeat(32)}` as const;

describe("envLines", () => {
  it("prints only the network lines before anything is deployed", () => {
    expect(envLines({ chainId: 44005, rpcUrl: "https://rpc-test.qday.info", token: T })).toBe(
      `VITE_CHAIN_ID=44005\nVITE_RPC_URL=https://rpc-test.qday.info\nVITE_TOKEN_ADDRESS=${T}`,
    );
  });

  it("round-trips through parseConfig with deploy blocks", () => {
    const text = envLines({
      chainId: 44005,
      rpcUrl: "https://rpc-test.qday.info",
      token: T,
      distributor: { kind: "distributor", address: D, block: "123", tx, from: D },
      scheduler: { kind: "scheduler", address: S, block: "124", tx, from: D },
      registries: { kind: "registries", address: D, block: "125", tx, from: D, identity: I, reputation: R },
    });
    expect(text).toContain("VITE_DIVISO_DISTRIBUTOR_DEPLOY_BLOCK=123");
    expect(text).toContain("VITE_DIVISO_SCHEDULER_DEPLOY_BLOCK=124");
    const env = Object.fromEntries(text.split("\n").map((l) => l.split("=") as [string, string]));
    const cfg = parseConfig(env);
    expect(cfg.errors).toEqual([]);
    expect(cfg.contracts).toEqual({ distributor: D, distributorDeployBlock: 123n, scheduler: S, schedulerDeployBlock: 124n });
    expect(cfg.erc8004).toEqual({ identity: I, reputation: R, keeperAgentId: undefined });
  });
});

describe("parseBook", () => {
  it("drops malformed entries and duplicates", () => {
    const b = parseBook({
      contacts: [{ address: D.toLowerCase(), label: "a" }, { address: D, label: "dup" }, { address: "nope" }, null],
      teams: [{ name: "T", members: [{ address: S, percent: "100" }, { address: "bad", percent: "1" }] }, { name: "", members: [] }],
    });
    expect(b.contacts).toEqual([{ address: D, label: "a" }]);
    expect(b.teams).toEqual([{ name: "T", members: [{ address: S, label: undefined, percent: "100" }] }]);
  });
  it("tolerates garbage", () => {
    expect(parseBook("x")).toEqual({ version: 1, contacts: [], teams: [] });
  });
});
