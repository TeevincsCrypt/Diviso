import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useDiviso } from "../hooks/useDiviso";
import { explorerAddress, explorerBlock, explorerTx } from "../lib/chain";
import { formatToken, shortAddress, shortHash } from "../lib/format";
import { explain } from "../lib/errors";
import { cx } from "../lib/cx";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "primary",
  className,
  busy,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const styles: Record<Variant, string> = {
    primary: "bg-wine-700 text-cream hover:bg-wine-800 disabled:bg-wine-300",
    secondary: "bg-white text-wine-700 border border-wine-200 hover:bg-wine-50 disabled:text-wine-300",
    ghost: "text-wine-700 hover:bg-wine-50 disabled:text-wine-300",
    danger: "bg-white text-red-700 border border-red-200 hover:bg-red-50 disabled:text-red-300",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed",
        styles[variant],
        className,
      )}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cx("inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("card p-5 sm:p-6", className)}>{children}</div>;
}

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "wine" | "green" | "amber" | "red" }) {
  const t = {
    neutral: "bg-stone-100 text-stone-700",
    wine: "bg-wine-100 text-wine-800",
    green: "bg-emerald-50 text-emerald-800",
    amber: "bg-amber-50 text-amber-800",
    red: "bg-red-50 text-red-700",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", t)}>{children}</span>;
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "error" | "success"; title?: string; children?: ReactNode }) {
  const t = {
    info: "border-wine-200 bg-wine-50 text-wine-900",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    error: "border-red-200 bg-red-50 text-red-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("rounded-2xl border px-4 py-3 text-sm", t)}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-1" : ""}>{children}</div>}
    </div>
  );
}

/** Loading / error / empty / data, so a failed read never looks like "no activity". */
export function AsyncView<T>({
  q,
  empty,
  isEmpty,
  children,
  what = "data",
}: {
  q: { isLoading: boolean; isError: boolean; error: unknown; data: T | undefined; refetch: () => unknown; isFetching?: boolean };
  empty?: ReactNode;
  isEmpty?: (d: T) => boolean;
  children: (d: T) => ReactNode;
  what?: string;
}) {
  if (q.isLoading)
    return (
      <div className="flex items-center gap-2 py-6 text-muted">
        <Spinner /> Loading {what} from Aevum…
      </div>
    );
  if (q.isError || q.data === undefined)
    return (
      <Notice tone="error" title={`Couldn't load ${what}.`}>
        <p>{explain(q.error)} This is a read error, not an empty result.</p>
        <Button variant="secondary" className="mt-2" onClick={() => q.refetch()} busy={q.isFetching}>
          Try again
        </Button>
      </Notice>
    );
  if (isEmpty?.(q.data)) return <>{empty}</>;
  return <>{children(q.data)}</>;
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="secondary"
      className="px-3 py-1.5 text-xs"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          /* clipboard blocked: text is still selectable */
        }
      }}
    >
      {done ? "Copied ✓" : label}
    </Button>
  );
}

export function AddressLink({ address, label, full }: { address: string; label?: string; full?: boolean }) {
  const { chain } = useDiviso();
  const url = explorerAddress(chain, address);
  const text = label ?? (full ? address : shortAddress(address));
  return url ? (
    <a className="mono text-wine-700 underline decoration-wine-200 underline-offset-2 hover:decoration-wine-700" href={url} target="_blank" rel="noreferrer" title={address}>
      {text}
    </a>
  ) : (
    <span className="mono" title={address}>
      {text}
    </span>
  );
}

export function TxLink({ hash, label }: { hash: string; label?: string }) {
  const { chain } = useDiviso();
  const url = explorerTx(chain, hash);
  return url ? (
    <a className="mono text-wine-700 underline decoration-wine-200 underline-offset-2 hover:decoration-wine-700" href={url} target="_blank" rel="noreferrer" title={hash}>
      {label ?? shortHash(hash)}
    </a>
  ) : (
    <span className="mono" title={hash}>
      {label ?? shortHash(hash)}
    </span>
  );
}

export function BlockLink({ block }: { block: bigint }) {
  const { chain } = useDiviso();
  const url = explorerBlock(chain, block);
  return url ? (
    <a className="mono text-wine-700 underline decoration-wine-200 underline-offset-2" href={url} target="_blank" rel="noreferrer">
      #{block.toString()}
    </a>
  ) : (
    <span className="mono">#{block.toString()}</span>
  );
}

export function Amount({ value, symbol = "tUSD8", className }: { value: bigint; symbol?: string; className?: string }) {
  return (
    <span className={cx("tabular-nums", className)}>
      {formatToken(value)} <span className="text-muted">{symbol}</span>
    </span>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-semibold text-ink">{label}</span>
      <div className="mt-1">{children}</div>
      {error ? <span className="mt-1 block text-xs text-red-700">{error}</span> : hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-stone-400 focus:border-wine-500 focus:outline-none focus:ring-2 focus:ring-wine-100";

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: { to: string; label: string } }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white/60 px-6 py-10 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
      {action && (
        <Link to={action.to} className="mt-4 inline-flex rounded-full bg-wine-700 px-4 py-2 text-sm font-semibold text-cream hover:bg-wine-800">
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function KV({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-2 last:border-0">
      <dt className="text-sm text-muted">{k}</dt>
      <dd className="text-sm text-ink">{children}</dd>
    </div>
  );
}
