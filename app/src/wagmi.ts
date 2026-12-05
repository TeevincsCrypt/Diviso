import { connectorsForWallets } from "@rainbow-me/rainbowkit";
import { injectedWallet, metaMaskWallet, rabbyWallet, walletConnectWallet } from "@rainbow-me/rainbowkit/wallets";
import { createConfig, http } from "wagmi";
import type { Chain } from "viem";
import { config } from "./lib/config";
import { makeChain } from "./lib/chain";

/** The one chain this build talks to (Aevum testnet, or a local fork for development). */
export const chain: Chain | undefined = config.network ? makeChain(config.network) : undefined;

const projectId = config.optional.walletConnectProjectId;

// Without a WalletConnect project id, any injected browser wallet (MetaMask, Rabby, …) still works.
const connectors = connectorsForWallets(
  projectId
    ? [
        { groupName: "Popular", wallets: [metaMaskWallet, rabbyWallet, walletConnectWallet] },
        { groupName: "More", wallets: [injectedWallet] },
      ]
    : [{ groupName: "Browser wallet", wallets: [injectedWallet] }],
  { appName: "Diviso", projectId: projectId ?? "not-set" },
);

export const wagmiConfig = chain
  ? createConfig({
      chains: [chain],
      connectors,
      // HTTPS polling only: Aevum has no WebSocket RPC.
      transports: { [chain.id]: http(chain.rpcUrls.default.http[0], { retryCount: 2, timeout: 20_000 }) },
      pollingInterval: 2_000,
    })
  : undefined;
