import { createContext, useContext } from "react";
import type { Chain, PublicClient } from "viem";
import type { AppConfig, ContractsConfig, Erc8004Config, NetworkConfig } from "../lib/config";

export interface DivisoContext {
  cfg: AppConfig;
  network: NetworkConfig;
  chain: Chain;
  client: PublicClient;
}

export const Ctx = createContext<DivisoContext | null>(null);

export function useDiviso(): DivisoContext {
  const v = useContext(Ctx);
  if (!v) throw new Error("useDiviso outside provider");
  return v;
}

/** Contracts config; pages that need it are wrapped in <RequireContracts>, so this is always defined there. */
export function useContracts(): ContractsConfig {
  const c = useDiviso().cfg.contracts;
  if (!c) throw new Error("contracts not configured");
  return c;
}

export function useErc8004(): Erc8004Config | undefined {
  return useDiviso().cfg.erc8004;
}
