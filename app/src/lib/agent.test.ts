import { describe, expect, it } from "vitest";
import { buildAgentRegistration } from "../../agent-registration";

describe("ERC-8004 registration file", () => {
  it("follows registration-v1 and binds to the on-chain agent once registered", () => {
    const r = buildAgentRegistration({
      VITE_SITE_URL: "https://diviso.example/",
      VITE_CHAIN_ID: "44005",
      VITE_KEEPER_ADDRESS: "0x5555555555555555555555555555555555555555",
      VITE_ERC8004_IDENTITY: "0x3333333333333333333333333333333333333333",
      VITE_KEEPER_AGENT_ID: "0",
    });
    expect(r.type).toBe("https://eips.ethereum.org/EIPS/eip-8004#registration-v1");
    expect(r.name).toBe("Diviso Keeper");
    expect(r.image).toBe("https://diviso.example/diviso-keeper.svg");
    expect(r.registrations).toEqual([{ agentId: 0, agentRegistry: "eip155:44005:0x3333333333333333333333333333333333333333" }]);
    expect(r.services).toContainEqual({ name: "agentWallet", endpoint: "eip155:44005:0x5555555555555555555555555555555555555555" });
    expect(r.supportedTrust).toEqual(["reputation"]);
  });
  it("has no registrations before the agent exists, and uses Vercel's URL", () => {
    const r = buildAgentRegistration({ VERCEL_PROJECT_PRODUCTION_URL: "diviso.vercel.app" });
    expect(r.registrations).toEqual([]);
    expect(r.services[0]).toEqual({ name: "web", endpoint: "https://diviso.vercel.app/agent" });
  });
});
