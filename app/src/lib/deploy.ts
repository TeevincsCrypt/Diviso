import { encodeDeployData, getAddress, keccak256, type Abi, type Address, type Hex, type PublicClient } from "viem";
import { DivisoDistributor, DivisoScheduler, ERC8004RegistryDeployer, IdentityRegistryUpgradeable, ReputationRegistryUpgradeable } from "../generated/contracts";
import { compareRuntimeCode, type CodeMatch } from "./code";

export interface Artifact {
  name: string;
  info: { compiler: string; evmVersion: string; source: string; bytecodeHash: string; deployedBytecodeHash: string };
  abi: Abi;
  bytecode: Hex;
  deployedBytecode: Hex;
  immutableReferences: Record<string, { start: number; length: number }[]>;
}

export const ARTIFACTS = {
  distributor: DivisoDistributor as unknown as Artifact,
  scheduler: DivisoScheduler as unknown as Artifact,
  registries: ERC8004RegistryDeployer as unknown as Artifact,
  identity: IdentityRegistryUpgradeable as unknown as Artifact,
  reputation: ReputationRegistryUpgradeable as unknown as Artifact,
};

export type DeployKind = "distributor" | "scheduler" | "registries";

/** EIP-1967 implementation slot: bytes32(uint256(keccak256("eip1967.proxy.implementation")) - 1). */
export const IMPLEMENTATION_SLOT = "0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc";

export function byteLength(hex: Hex): number {
  return (hex.length - 2) / 2;
}

export function deployData(a: Artifact, args: readonly unknown[]): Hex {
  return encodeDeployData({ abi: a.abi, bytecode: a.bytecode, args } as never);
}

export interface Check {
  label: string;
  value: string;
  ok: boolean | undefined; // undefined = informational
}

export interface DeployRecord {
  kind: DeployKind;
  address: Address;
  block: string; // decimal, as it goes into the env var
  tx: Hex;
  from: Address;
  /** registries only */
  identity?: Address;
  reputation?: Address;
}

export interface Verification {
  ok: boolean;
  checks: Check[];
  code: CodeMatch;
  identity?: Address;
  reputation?: Address;
}

const eq = (a: string | undefined, b: string | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

/**
 * Reads a freshly deployed contract back from the chain: runtime code vs the compiled artifact (immutables
 * masked) plus the key getters. `ok` is true only if every check with an expectation passes.
 */
export async function verifyDeployment(
  client: PublicClient,
  kind: DeployKind,
  address: Address,
  expect: { token: Address; owner?: Address },
): Promise<Verification> {
  const art = ARTIFACTS[kind];
  const code = compareRuntimeCode(await client.getCode({ address }), art.deployedBytecode, art.immutableReferences);
  const checks: Check[] = [
    { label: "Runtime code matches the compiled artifact (immutables masked)", value: `${code.deployedSize} bytes`, ok: code.matches },
  ];
  const read = <T,>(a: Artifact, at: Address, fn: string, args: readonly unknown[] = []) =>
    client.readContract({ address: at, abi: a.abi, functionName: fn, args } as never) as Promise<T>;

  let identity: Address | undefined;
  let reputation: Address | undefined;
  try {
    if (kind === "distributor" || kind === "scheduler") {
      const token = await read<Address>(art, address, "token");
      checks.push({ label: "token()", value: token, ok: eq(token, expect.token) });
      const maxR = await read<bigint>(art, address, "MAX_RECIPIENTS");
      checks.push({ label: "MAX_RECIPIENTS()", value: maxR.toString(), ok: maxR === 50n });
      if (kind === "distributor") {
        const n = await read<bigint>(art, address, "distributionCount");
        checks.push({ label: "distributionCount()", value: n.toString(), ok: undefined });
      } else {
        const maxP = await read<bigint>(art, address, "MAX_PAYMENTS");
        checks.push({ label: "MAX_PAYMENTS()", value: maxP.toString(), ok: maxP === 24n });
        const n = await read<bigint>(art, address, "scheduleCount");
        checks.push({ label: "scheduleCount()", value: n.toString(), ok: undefined });
      }
    } else {
      identity = getAddress(await read<Address>(art, address, "identityRegistry"));
      reputation = getAddress(await read<Address>(art, address, "reputationRegistry"));
      const owner = await read<Address>(art, address, "registryOwner");
      const idImpl = await read<Address>(art, address, "identityImplementation");
      const repImpl = await read<Address>(art, address, "reputationImplementation");
      checks.push({ label: "registryOwner()", value: owner, ok: expect.owner ? eq(owner, expect.owner) : undefined });
      checks.push({ label: "Identity Registry (proxy)", value: identity, ok: true });
      checks.push({ label: "Reputation Registry (proxy)", value: reputation, ok: true });

      const I = ARTIFACTS.identity;
      const R = ARTIFACTS.reputation;
      const idOwner = await read<Address>(I, identity, "owner");
      checks.push({ label: "Identity owner()", value: idOwner, ok: eq(idOwner, owner) });
      checks.push({ label: "Identity name()", value: await read<string>(I, identity, "name"), ok: undefined });
      checks.push({ label: "Identity getVersion()", value: await read<string>(I, identity, "getVersion"), ok: undefined });
      const repOwner = await read<Address>(R, reputation, "owner");
      checks.push({ label: "Reputation owner()", value: repOwner, ok: eq(repOwner, owner) });
      const linked = await read<Address>(R, reputation, "getIdentityRegistry");
      checks.push({ label: "Reputation getIdentityRegistry()", value: linked, ok: eq(linked, identity) });

      for (const [label, proxy, impl, a] of [
        ["Identity", identity, idImpl, I],
        ["Reputation", reputation, repImpl, R],
      ] as const) {
        const slot = await client.getStorageAt({ address: proxy, slot: IMPLEMENTATION_SLOT });
        const slotImpl = slot ? getAddress(`0x${slot.slice(-40)}`) : undefined;
        checks.push({ label: `${label} proxy → implementation (EIP-1967 slot)`, value: slotImpl ?? "empty", ok: eq(slotImpl, impl) });
        const implCode = compareRuntimeCode(await client.getCode({ address: impl }), a.deployedBytecode, a.immutableReferences);
        checks.push({ label: `${label} implementation code matches upstream artifact`, value: `${implCode.deployedSize} bytes`, ok: implCode.matches });
      }
    }
  } catch (e) {
    checks.push({ label: "Read-back", value: e instanceof Error ? e.message.split("\n")[0] : String(e), ok: false });
  }
  return { ok: checks.every((c) => c.ok !== false), checks, code, identity, reputation };
}

/** Which Diviso artifact does this address run? Used by "load from transaction hash". */
export async function detectKind(client: PublicClient, address: Address): Promise<DeployKind | undefined> {
  const code = await client.getCode({ address });
  for (const kind of ["distributor", "scheduler", "registries"] as const) {
    const a = ARTIFACTS[kind];
    if (compareRuntimeCode(code, a.deployedBytecode, a.immutableReferences).matches) return kind;
  }
  return undefined;
}

export interface EnvInput {
  chainId: number;
  rpcUrl: string;
  token: Address;
  distributor?: DeployRecord;
  scheduler?: DeployRecord;
  registries?: DeployRecord;
}

/** The exact KEY=value lines for Vercel. Only includes deployments that passed read-back. */
export function envLines(e: EnvInput): string {
  const l = [`VITE_CHAIN_ID=${e.chainId}`, `VITE_RPC_URL=${e.rpcUrl}`, `VITE_TOKEN_ADDRESS=${e.token}`];
  if (e.distributor) l.push(`VITE_DIVISO_DISTRIBUTOR_ADDRESS=${e.distributor.address}`, `VITE_DIVISO_DISTRIBUTOR_DEPLOY_BLOCK=${e.distributor.block}`);
  if (e.scheduler) l.push(`VITE_DIVISO_SCHEDULER_ADDRESS=${e.scheduler.address}`, `VITE_DIVISO_SCHEDULER_DEPLOY_BLOCK=${e.scheduler.block}`);
  if (e.registries?.identity && e.registries.reputation)
    l.push(`VITE_ERC8004_IDENTITY=${e.registries.identity}`, `VITE_ERC8004_REPUTATION=${e.registries.reputation}`);
  return l.join("\n");
}

export function dataHash(data: Hex): Hex {
  return keccak256(data);
}
