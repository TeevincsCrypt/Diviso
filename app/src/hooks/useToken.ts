import { useAccount } from "wagmi";
import type { Address } from "viem";
import { erc20Abi } from "../lib/token";
import { useDiviso } from "./useDiviso";
import { useRead } from "./useReads";

/** tUSD8 + gas balances of the connected wallet. Refreshes every 10 s. */
export function useBalances() {
  const { network } = useDiviso();
  const { address } = useAccount();
  return useRead(
    ["balances", address],
    async (client) => {
      const [token, gas] = await Promise.all([
        client.readContract({ address: network.token, abi: erc20Abi, functionName: "balanceOf", args: [address as Address] }),
        client.getBalance({ address: address as Address }),
      ]);
      return { token, gas };
    },
    { enabled: !!address, refetchInterval: 10_000 },
  );
}
