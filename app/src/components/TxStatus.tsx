import type { TxState } from "../hooks/useTx";
import { Button, Notice, Spinner, TxLink } from "./ui";

/** One line of status for a transaction, with a "check again" for slow confirmations. */
export function TxStatus({ state, label, onRecheck }: { state: TxState; label: string; onRecheck?: () => void }) {
  switch (state.phase) {
    case "idle":
      return null;
    case "simulating":
      return (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> {label}: checking it will succeed…
        </p>
      );
    case "signing":
      return (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> {label}: confirm in your wallet…
        </p>
      );
    case "pending":
      return (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> {label}: waiting for the block… {state.hash && <TxLink hash={state.hash} />}
        </p>
      );
    case "slow":
      return (
        <Notice tone="warn" title={`${label}: still confirming`}>
          {state.hash && (
            <p>
              Sent as <TxLink hash={state.hash} />. Don't send it again.
            </p>
          )}
          {onRecheck && (
            <Button variant="secondary" className="mt-2" onClick={onRecheck}>
              Check again
            </Button>
          )}
        </Notice>
      );
    case "success":
      return (
        <p className="text-sm text-emerald-800">
          ✓ {label} confirmed {state.hash && <TxLink hash={state.hash} />}
        </p>
      );
    case "reverted":
    case "error":
      return (
        <Notice tone="error" title={`${label} didn't go through`}>
          {state.error}
          {state.hash && (
            <p className="mt-1">
              Transaction: <TxLink hash={state.hash} />
            </p>
          )}
        </Notice>
      );
  }
}
