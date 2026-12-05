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
    primary: "bg-wine-700 text-white shadow-[0_10px_24px_-12px_rgb(100_21_50/0.7)] hover:bg-wine-800 disabled:bg-wine-300 disabled:shadow-none",
    secondary: "bg-wine-50 text-wine-800 hover:bg-wine-100 disabled:text-wine-300",
    ghost: "text-wine-700 hover:bg-wine-50 disabled:text-wine-300",
    danger: "bg-white text-red-700 border border-red-200 hover:bg-red-50 disabled:text-red-300",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition disabled:cursor-not-allowed",
        styles[variant],
        className,
      )}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

/** The circled arrow used on call-to-action pills. */
export function ArrowDot({ className, light }: { className?: string; light?: boolean }) {
  return (
    <span
      aria-hidden
      className={cx("flex h-11 w-11 shrink-0 items-center justify-center rounded-full", light ? "bg-white text-wine-700" : "bg-wine-700 text-white", className)}
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 6l6 6-6 6" />
      </svg>
    </span>
  );
}

/** Light pill with a filled arrow circle at the end: the primary call to action. */
export function PillLink({ to, children, className, onDark }: { to: string; children: ReactNode; className?: string; onDark?: boolean }) {
  return (
    <Link
      to={to}
      className={cx(
        "group inline-flex items-center gap-4 rounded-full py-1 pr-1 pl-7 text-base font-semibold transition",
        onDark ? "bg-white/15 text-white ring-1 ring-white/25 hover:bg-white/25" : "bg-wine-100 text-ink hover:bg-wine-200",
        className,
      )}
    >
      {children}
      <ArrowDot light={onDark} className="transition group-hover:translate-x-0.5" />
    </Link>
  );
}

/** Four-point sparkle accent. */
export function Sparkle({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={cx("h-9 w-9 text-wine-600", className)} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M20 4v12M20 24v12M4 20h12M24 20h12" />
    </svg>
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
  return <div className={cx("card p-6 sm:p-8", className)}>{children}</div>;
}

export function PageTitle({ title, subtitle, right, eyebrow }: { title: string; subtitle?: ReactNode; right?: ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="mb-2 text-xs font-bold tracking-[0.18em] text-wine-600 uppercase">{eyebrow}</p>}
        <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "wine" | "green" | "amber" | "red" }) {
  const t = {
    neutral: "bg-mist text-stone-700",
    wine: "bg-wine-100 text-wine-800",
    green: "bg-emerald-50 text-emerald-800",
    amber: "bg-amber-50 text-amber-800",
    red: "bg-red-50 text-red-700",
  }[tone];
  return <span className={cx("inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold", t)}>{children}</span>;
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
  "w-full rounded-2xl border border-line bg-mist/60 px-4 py-2.5 text-sm text-ink placeholder:text-stone-400 transition focus:border-wine-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-wine-100";

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: { to: string; label: string } }) {
  return (
    <div className="rounded-[1.75rem] border border-dashed border-wine-200 bg-mist/60 px-6 py-12 text-center">
      <p className="font-display text-lg font-bold text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
      {action && (
        <Link to={action.to} className="mt-5 inline-flex rounded-full bg-wine-700 px-6 py-3 text-sm font-semibold text-white hover:bg-wine-800">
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
