import { getAddress, isAddress, type Address } from "viem";

/**
 * Env-driven configuration, validated once at startup. Never throws: every problem is collected so the app can
 * show a "not configured" screen instead of crashing.
 *
 * Three levels, so the /deploy page works before any Diviso contract exists:
 *  - network   (required everywhere):        VITE_CHAIN_ID, VITE_RPC_URL, VITE_TOKEN_ADDRESS
 *  - contracts (pay / schedule / history):   VITE_DIVISO_{DISTRIBUTOR,SCHEDULER}_{ADDRESS,DEPLOY_BLOCK}
 *  - erc8004   (keeper identity/reputation): VITE_ERC8004_IDENTITY, VITE_ERC8004_REPUTATION, VITE_KEEPER_AGENT_ID
 */

/** Chains this build may talk to. Testnet only (no mainnet config by design). */
export const AEVUM_TESTNET_ID = 44005;
export const AEVUM_FORK_ID = 440050; // local `anvil --fork-url ... --chain-id 440050`
export const ANVIL_ID = 31337;
export const SUPPORTED_CHAIN_IDS = [AEVUM_TESTNET_ID, AEVUM_FORK_ID, ANVIL_ID] as const;

export const TUSD8_ADDRESS: Address = "0x456569838f1d43009A91ebA4263147Afd7233483";

export interface NetworkConfig {
  chainId: number;
  rpcUrl: string;
  token: Address;
}

export interface ContractsConfig {
  distributor: Address;
  distributorDeployBlock: bigint;
  scheduler: Address;
  schedulerDeployBlock: bigint;
}

export interface Erc8004Config {
  identity: Address;
  reputation: Address;
  /** undefined until the keeper agent has been registered. */
  keeperAgentId?: bigint;
}

export interface OptionalConfig {
  keeperAddress?: Address;
  walletConnectProjectId?: string;
  repoUrl: string;
  siteUrl?: string;
}

export interface ConfigIssue {
  key: string;
  problem: string;
}

export interface AppConfig {
  network?: NetworkConfig;
  contracts?: ContractsConfig;
  erc8004?: Erc8004Config;
  optional: OptionalConfig;
  /** Invalid values (always shown). */
  errors: ConfigIssue[];
  /** Keys that are simply not set yet. */
  missing: string[];
}

export type RawEnv = Record<string, string | undefined>;

const DEFAULT_REPO = "https://github.com/TeevincsCrypt/Diviso";

function str(env: RawEnv, key: string): string | undefined {
  const v = env[key]?.trim();
  return v ? v : undefined;
}

export function parseConfig(env: RawEnv): AppConfig {
  const errors: ConfigIssue[] = [];
  const missing: string[] = [];

  const address = (key: string): Address | undefined => {
    const v = str(env, key);
    if (v === undefined) {
      missing.push(key);
      return undefined;
    }
    if (!isAddress(v, { strict: false })) {
      errors.push({ key, problem: `"${v}" is not a valid 0x address` });
      return undefined;
    }
    const a = getAddress(v);
    if (a === "0x0000000000000000000000000000000000000000") {
      errors.push({ key, problem: "is the zero address" });
      return undefined;
    }
    return a;
  };

  const uint = (key: string, opts: { required: boolean }): bigint | undefined => {
    const v = str(env, key);
    if (v === undefined) {
      if (opts.required) missing.push(key);
      return undefined;
    }
    if (!/^\d+$/.test(v)) {
      errors.push({ key, problem: `"${v}" must be a whole number` });
      return undefined;
    }
    return BigInt(v);
  };

  // --- network
  let network: NetworkConfig | undefined;
  const chainIdRaw = uint("VITE_CHAIN_ID", { required: true });
  let chainId: number | undefined;
  if (chainIdRaw !== undefined) {
    chainId = Number(chainIdRaw);
    if (!(SUPPORTED_CHAIN_IDS as readonly number[]).includes(chainId)) {
      errors.push({
        key: "VITE_CHAIN_ID",
        problem: `${chainId} is not supported. Use 44005 (Aevum testnet); 440050 or 31337 only for local testing.`,
      });
      chainId = undefined;
    }
  }
  const rpcUrl = str(env, "VITE_RPC_URL");
  if (rpcUrl === undefined) missing.push("VITE_RPC_URL");
  else if (!/^https?:\/\/[^\s]+$/.test(rpcUrl)) errors.push({ key: "VITE_RPC_URL", problem: "must be an http(s) URL" });
  else if (chainId === AEVUM_TESTNET_ID && !rpcUrl.startsWith("https://"))
    errors.push({ key: "VITE_RPC_URL", problem: "must use https:// on Aevum testnet" });
  const token = address("VITE_TOKEN_ADDRESS");
  if (token && chainId === AEVUM_TESTNET_ID && token !== TUSD8_ADDRESS)
    errors.push({ key: "VITE_TOKEN_ADDRESS", problem: `must be tUSD8 (${TUSD8_ADDRESS}) on Aevum testnet` });
  if (chainId !== undefined && rpcUrl && token && !errors.some((e) => e.key.startsWith("VITE_RPC") || e.key.startsWith("VITE_TOKEN")))
    network = { chainId, rpcUrl, token };

  // --- contracts
  const distributor = address("VITE_DIVISO_DISTRIBUTOR_ADDRESS");
  const distributorDeployBlock = uint("VITE_DIVISO_DISTRIBUTOR_DEPLOY_BLOCK", { required: true });
  const scheduler = address("VITE_DIVISO_SCHEDULER_ADDRESS");
  const schedulerDeployBlock = uint("VITE_DIVISO_SCHEDULER_DEPLOY_BLOCK", { required: true });
  if (distributor && scheduler && distributor === scheduler)
    errors.push({ key: "VITE_DIVISO_SCHEDULER_ADDRESS", problem: "is the same as the distributor address" });
  const contracts =
    distributor && scheduler && distributorDeployBlock !== undefined && schedulerDeployBlock !== undefined && distributor !== scheduler
      ? { distributor, distributorDeployBlock, scheduler, schedulerDeployBlock }
      : undefined;

  // --- erc8004
  const identity = address("VITE_ERC8004_IDENTITY");
  const reputation = address("VITE_ERC8004_REPUTATION");
  const keeperAgentId = uint("VITE_KEEPER_AGENT_ID", { required: true });
  const erc8004 = identity && reputation ? { identity, reputation, keeperAgentId } : undefined;

  // --- optional
  const keeperRaw = str(env, "VITE_KEEPER_ADDRESS");
  let keeperAddress: Address | undefined;
  if (keeperRaw) {
    if (isAddress(keeperRaw, { strict: false })) keeperAddress = getAddress(keeperRaw);
    else errors.push({ key: "VITE_KEEPER_ADDRESS", problem: `"${keeperRaw}" is not a valid 0x address` });
  }
  const optional: OptionalConfig = {
    keeperAddress,
    walletConnectProjectId: str(env, "VITE_WC_PROJECT_ID"),
    repoUrl: str(env, "VITE_REPO_URL") ?? DEFAULT_REPO,
    siteUrl: str(env, "VITE_SITE_URL"),
  };

  return { network, contracts, erc8004, optional, errors, missing };
}

export const config: AppConfig = parseConfig(import.meta.env as unknown as RawEnv);
