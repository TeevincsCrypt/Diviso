import { formatUnits } from "viem";
import { TOKEN_DECIMALS } from "./allocation";

/** "1,234.5" style display of a base-unit amount. Exact: string math, no floats. */
export function formatToken(v: bigint, decimals = TOKEN_DECIMALS, maxFraction = decimals): string {
  const s = formatUnits(v, decimals);
  const [whole, frac = ""] = s.split(".");
  const w = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const f = frac.slice(0, maxFraction).replace(/0+$/, "");
  return f ? `${w}.${f}` : w;
}

export function shortAddress(a?: string): string {
  return a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "";
}

export function shortHash(h?: string): string {
  return h ? `${h.slice(0, 10)}…${h.slice(-6)}` : "";
}

export function formatDateTime(unixSeconds: bigint | number, withZone = true): string {
  const d = new Date(Number(unixSeconds) * 1000);
  // dateStyle/timeStyle can't be combined with timeZoneName (browsers throw), so spell out the parts.
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(withZone ? { timeZoneName: "short" } : {}),
  });
}

export function relativeTime(unixSeconds: bigint | number, nowMs = Date.now()): string {
  const diff = Number(unixSeconds) * 1000 - nowMs;
  const abs = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [
    [86_400_000, "day"],
    [3_600_000, "hour"],
    [60_000, "minute"],
    [1000, "second"],
  ];
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  for (const [ms, unit] of units) if (abs >= ms || unit === "second") return rtf.format(Math.round(diff / ms), unit);
  return "";
}

export const sameAddr = (a?: string, b?: string): boolean => !!a && !!b && a.toLowerCase() === b.toLowerCase();
