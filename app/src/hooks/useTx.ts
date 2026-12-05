import { useCallback, useRef, useState } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { TimeoutError, type Abi, type Hash, type TransactionReceipt } from "viem";
import { useDiviso } from "./useDiviso";
import { explain } from "../lib/errors";

export type TxPhase = "idle" | "simulating" | "signing" | "pending" | "slow" | "success" | "reverted" | "error";

export interface TxState {
  phase: TxPhase;
  hash?: Hash;
  receipt?: TransactionReceipt;
  error?: string;
}

export interface WriteRequest {
  address: `0x${string}`;
  abi: Abi;
  functionName: string;
  args?: readonly unknown[];
}

const RECEIPT_TIMEOUT_MS = 60_000;

/**
 * Simulate → sign (legacy tx, explicit chain) → wait for the receipt with a timeout. On timeout the hash is kept
 * and `recheck()` polls again, so a slow network never looks like a failure or causes a double send.
 */
export function useTx() {
  const { chain, client } = useDiviso();
  const { address } = useAccount();
  const { data: wallet } = useWalletClient({ chainId: chain.id });
  const [state, setState] = useState<TxState>({ phase: "idle" });
  const busy = useRef(false);

  const wait = useCallback(
    async (hash: Hash) => {
      setState({ phase: "pending", hash });
      try {
        const receipt = await client.waitForTransactionReceipt({ hash, timeout: RECEIPT_TIMEOUT_MS, pollingInterval: 1_500 });
        const ok = receipt.status === "success";
        setState({ phase: ok ? "success" : "reverted", hash, receipt, error: ok ? undefined : "The transaction was mined but reverted. Nothing was paid." });
        return receipt;
      } catch (e) {
        if (e instanceof TimeoutError || /timed? ?out/i.test(String(e))) {
          setState({ phase: "slow", hash, error: "Still waiting for the network to confirm. Your transaction was sent; check again in a moment." });
        } else {
          setState({ phase: "error", hash, error: explain(e) });
        }
        return undefined;
      }
    },
    [client],
  );

  const send = useCallback(
    async (req: WriteRequest): Promise<TransactionReceipt | undefined> => {
      if (busy.current) return undefined;
      busy.current = true;
      try {
        if (!wallet || !address) {
          setState({ phase: "error", error: "Connect your wallet first." });
          return undefined;
        }
        setState({ phase: "simulating" });
        const { request } = await client.simulateContract({ ...req, account: address } as never);
        setState({ phase: "signing" });
        const gasPrice = await client.getGasPrice();
        const hash = await wallet.writeContract({
          ...(request as object),
          account: address,
          chain, // always explicit
          type: "legacy", // Aevum: legacy (type 0) transactions
          gasPrice,
        } as never);
        return await wait(hash);
      } catch (e) {
        setState({ phase: "error", error: explain(e) });
        return undefined;
      } finally {
        busy.current = false;
      }
    },
    [wallet, address, client, chain, wait],
  );

  const recheck = useCallback(() => (state.hash ? wait(state.hash) : undefined), [state.hash, wait]);
  const reset = useCallback(() => setState({ phase: "idle" }), []);

  return { state, send, wait, recheck, reset, setState };
}
