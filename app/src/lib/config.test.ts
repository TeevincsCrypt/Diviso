import { describe, expect, it } from "vitest";
import { parseConfig } from "./config";

const full = {
  VITE_CHAIN_ID: "44005",
  VITE_RPC_URL: "https://rpc-test.qday.info",
  VITE_TOKEN_ADDRESS: "0x456569838f1d43009A91ebA4263147Afd7233483",
  VITE_DIVISO_DISTRIBUTOR_ADDRESS: "0x1111111111111111111111111111111111111111",
  VITE_DIVISO_DISTRIBUTOR_DEPLOY_BLOCK: "4926104",
  VITE_DIVISO_SCHEDULER_ADDRESS: "0x2222222222222222222222222222222222222222",
  VITE_DIVISO_SCHEDULER_DEPLOY_BLOCK: "4926105",
  VITE_ERC8004_IDENTITY: "0x3333333333333333333333333333333333333333",
  VITE_ERC8004_REPUTATION: "0x4444444444444444444444444444444444444444",
  VITE_KEEPER_AGENT_ID: "0",
};

describe("parseConfig", () => {
  it("parses a complete config", () => {
    const c = parseConfig(full);
    expect(c.errors).toEqual([]);
    expect(c.missing).toEqual([]);
    expect(c.network?.chainId).toBe(44005);
    expect(c.contracts?.distributorDeployBlock).toBe(4926104n);
    expect(c.erc8004?.keeperAgentId).toBe(0n);
  });

  it("works with only the network set (so /deploy can run first)", () => {
    const c = parseConfig({ VITE_CHAIN_ID: "44005", VITE_RPC_URL: full.VITE_RPC_URL, VITE_TOKEN_ADDRESS: full.VITE_TOKEN_ADDRESS });
    expect(c.network).toBeDefined();
    expect(c.contracts).toBeUndefined();
    expect(c.erc8004).toBeUndefined();
    expect(c.errors).toEqual([]);
    expect(c.missing).toContain("VITE_DIVISO_DISTRIBUTOR_ADDRESS");
  });

  it("reports nothing configured without crashing", () => {
    const c = parseConfig({});
    expect(c.network).toBeUndefined();
    expect(c.missing).toContain("VITE_CHAIN_ID");
  });

  it("flags invalid values", () => {
    const c = parseConfig({
      ...full,
      VITE_CHAIN_ID: "1",
      VITE_DIVISO_DISTRIBUTOR_ADDRESS: "0x123",
      VITE_DIVISO_SCHEDULER_DEPLOY_BLOCK: "12.5",
      VITE_ERC8004_IDENTITY: "0x0000000000000000000000000000000000000000",
    });
    const keys = c.errors.map((e) => e.key);
    expect(keys).toEqual(
      expect.arrayContaining(["VITE_CHAIN_ID", "VITE_DIVISO_DISTRIBUTOR_ADDRESS", "VITE_DIVISO_SCHEDULER_DEPLOY_BLOCK", "VITE_ERC8004_IDENTITY"]),
    );
    expect(c.network).toBeUndefined();
    expect(c.contracts).toBeUndefined();
  });

  it("requires tUSD8 and https on the real testnet", () => {
    expect(parseConfig({ ...full, VITE_TOKEN_ADDRESS: "0x1111111111111111111111111111111111111111" }).errors[0].key).toBe("VITE_TOKEN_ADDRESS");
    expect(parseConfig({ ...full, VITE_RPC_URL: "http://rpc-test.qday.info" }).errors[0].key).toBe("VITE_RPC_URL");
  });

  it("allows the local fork", () => {
    const c = parseConfig({ ...full, VITE_CHAIN_ID: "440050", VITE_RPC_URL: "http://127.0.0.1:8555" });
    expect(c.errors).toEqual([]);
    expect(c.network?.chainId).toBe(440050);
  });

  it("keeper agent id is optional until registered", () => {
    const c = parseConfig({ ...full, VITE_KEEPER_AGENT_ID: "" });
    expect(c.erc8004?.keeperAgentId).toBeUndefined();
    expect(c.missing).toContain("VITE_KEEPER_AGENT_ID");
  });

  it("rejects identical distributor and scheduler", () => {
    const c = parseConfig({ ...full, VITE_DIVISO_SCHEDULER_ADDRESS: full.VITE_DIVISO_DISTRIBUTOR_ADDRESS });
    expect(c.contracts).toBeUndefined();
  });
});
