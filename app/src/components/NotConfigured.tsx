import { config } from "../lib/config";
import { Logo } from "./Logo";

const NETWORK_LINES = `VITE_CHAIN_ID=44005
VITE_RPC_URL=https://rpc-test.qday.info
VITE_TOKEN_ADDRESS=0x456569838f1d43009A91ebA4263147Afd7233483`;

/**
 * Shown instead of the app when the network env vars are missing or invalid. Rendered outside every provider,
 * so it cannot crash on a bad config.
 */
export function NotConfigured() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-16">
      <div className="flex items-center gap-3">
        <Logo size={40} />
        <h1 className="text-2xl font-bold text-wine-800">Diviso isn't configured yet</h1>
      </div>
      <p className="mt-4 text-muted">
        This build has no valid network settings, so it can't talk to Aevum. Nothing is broken: add the environment
        variables below and redeploy.
      </p>
      {config.errors.length > 0 && (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
          <p className="font-semibold">These values are invalid:</p>
          <ul className="mt-2 list-disc pl-5">
            {config.errors.map((e) => (
              <li key={e.key}>
                <code>{e.key}</code> {e.problem}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card mt-6 p-5">
        <p className="font-semibold">Step 1. Add these three variables</p>
        <pre className="mono mt-3 overflow-x-auto rounded-xl bg-stone-50 p-3 text-xs">{NETWORK_LINES}</pre>
        <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Vercel → your project → Settings → Environment Variables.</li>
          <li>Paste each line (name on the left of “=”, value on the right).</li>
          <li>Deployments → the latest one → ⋯ → Redeploy.</li>
        </ol>
        <p className="mt-4 text-sm text-muted">
          Running locally? Copy <code>app/.env.example</code> to <code>app/.env.local</code> and restart <code>pnpm dev</code>.
        </p>
      </div>
      <p className="mt-6 text-sm text-muted">
        Step 2 happens inside the app: open <code>/deploy</code> to deploy the Diviso contracts from your own wallet.
      </p>
    </main>
  );
}
