import { Link, Outlet } from "react-router-dom";
import { useDiviso } from "../hooks/useDiviso";
import { Card, Notice } from "./ui";

/** Pay / schedule / history need the Diviso contracts. Until they're configured, point to /deploy. */
export function RequireContracts() {
  const { cfg } = useDiviso();
  if (cfg.contracts) return <Outlet />;
  const missing = cfg.missing.filter((k) => k.startsWith("VITE_DIVISO_"));
  const errors = cfg.errors.filter((e) => e.key.startsWith("VITE_DIVISO_"));
  return (
    <Card className="mx-auto max-w-xl">
      <h1 className="text-xl font-bold">The Diviso contracts aren't set up yet</h1>
      <p className="mt-2 text-muted">
        This page needs the DivisoDistributor and DivisoScheduler addresses. Deploy them from your wallet on the{" "}
        <Link className="font-semibold text-wine-700 underline" to="/deploy">
          Deploy page
        </Link>
        , copy the lines it prints into Vercel, and redeploy.
      </p>
      {errors.length > 0 && (
        <div className="mt-4">
          <Notice tone="error" title="Invalid values">
            <ul className="list-disc pl-5">
              {errors.map((e) => (
                <li key={e.key}>
                  <code>{e.key}</code> {e.problem}
                </li>
              ))}
            </ul>
          </Notice>
        </div>
      )}
      {missing.length > 0 && (
        <p className="mt-4 text-sm text-muted">
          Missing: {missing.map((k) => <code key={k} className="mr-2 rounded bg-stone-100 px-1">{k}</code>)}
        </p>
      )}
    </Card>
  );
}
