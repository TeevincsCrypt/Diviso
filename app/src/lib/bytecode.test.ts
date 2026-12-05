import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { keccak256 } from "viem";
import * as generated from "../generated/contracts";

const out = join(__dirname, "..", "..", "..", "contracts", "out");
const files: Record<string, string> = {
  DivisoDistributor: "DivisoDistributor.sol",
  DivisoScheduler: "DivisoScheduler.sol",
  ERC8004RegistryDeployer: "ERC8004RegistryDeployer.sol",
  IdentityRegistryUpgradeable: "IdentityRegistryUpgradeable.sol",
  ReputationRegistryUpgradeable: "ReputationRegistryUpgradeable.sol",
};

// CI builds the contracts first; locally run `make build` (forge build) before `pnpm test`.
const built = existsSync(join(out, "DivisoDistributor.sol", "DivisoDistributor.json"));

describe.runIf(built)("embedded bytecode matches the compiled artifact", () => {
  for (const [name, file] of Object.entries(files)) {
    it(name, () => {
      const artifact = JSON.parse(readFileSync(join(out, file, `${name}.json`), "utf8"));
      const g = (generated as Record<string, { bytecode: `0x${string}`; abi: unknown; info: { bytecodeHash: string; evmVersion: string } }>)[name];
      expect(keccak256(g.bytecode)).toBe(keccak256(artifact.bytecode.object));
      expect(g.info.bytecodeHash).toBe(keccak256(artifact.bytecode.object));
      expect(g.info.evmVersion).toBe("shanghai");
      expect(JSON.stringify(g.abi)).toBe(JSON.stringify(artifact.abi));
    });
  }
});

describe.runIf(!built)("embedded bytecode", () => {
  it.skip("skipped: run `forge build` in contracts/ first", () => {});
});

describe("compareRuntimeCode", async () => {
  const { compareRuntimeCode } = await import("./code");
  const { DivisoDistributor } = generated;
  it("matches when only immutables differ, and fails otherwise", () => {
    const refs = DivisoDistributor.immutableReferences;
    const ranges = Object.values(refs).flat();
    expect(ranges.length).toBeGreaterThan(0);
    // write a fake token address into the immutable slot
    const chars = DivisoDistributor.deployedBytecode.slice(2).split("");
    for (const { start, length } of ranges) for (let i = start * 2; i < (start + length) * 2; i++) chars[i] = "a";
    const withImmutable = `0x${chars.join("")}` as `0x${string}`;
    expect(compareRuntimeCode(withImmutable, DivisoDistributor.deployedBytecode, refs).matches).toBe(true);
    const tampered = (withImmutable.slice(0, 10) + (withImmutable[10] === "f" ? "e" : "f") + withImmutable.slice(11)) as `0x${string}`;
    expect(compareRuntimeCode(tampered, DivisoDistributor.deployedBytecode, refs).matches).toBe(false);
    expect(compareRuntimeCode("0x", DivisoDistributor.deployedBytecode, refs).matches).toBe(false);
  });
});
