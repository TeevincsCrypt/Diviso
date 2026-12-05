import { isAddress, getAddress, parseUnits, type Address } from "viem";

/**
 * Exact mirror of contracts/src/lib/DivisoAllocation.sol. All amounts are bigint base units (tUSD8: 6 decimals).
 * amount_i = floor(total * bps_i / 10000) for all but the last; the last gets total - sum(others).
 */
export const BPS_DENOMINATOR = 10_000n;
export const MAX_RECIPIENTS = 50;
export const MAX_NAME_BYTES = 64;
export const TOKEN_DECIMALS = 6;

export function splitAmounts(total: bigint, bps: readonly number[]): bigint[] {
  const n = bps.length;
  if (n === 0) return [];
  const out: bigint[] = [];
  let allocated = 0n;
  for (let i = 0; i < n - 1; i++) {
    const a = (total * BigInt(bps[i])) / BPS_DENOMINATOR;
    out.push(a);
    allocated += a;
  }
  out.push(total > allocated ? total - allocated : 0n);
  return out;
}

/** Even split in bps; the last recipient gets the leftover basis points (same as the contract tests). */
export function evenBps(n: number): number[] {
  if (n <= 0) return [];
  const each = Math.floor(10_000 / n);
  const out = Array.from({ length: n }, () => each);
  out[n - 1] = 10_000 - each * (n - 1);
  return out;
}

/**
 * Parses a percentage typed by a user ("12.5", "33.33", "100") into basis points without floats.
 * Returns undefined if it isn't a number with at most 2 decimals between 0 and 100.
 */
export function percentToBps(input: string): number | undefined {
  const s = input.trim();
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(s)) return undefined;
  const [whole, frac = ""] = s.split(".");
  const bps = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return bps <= 10_000 ? bps : undefined;
}

export function bpsToPercent(bps: number): string {
  const whole = Math.floor(bps / 100);
  const frac = bps % 100;
  return frac === 0 ? `${whole}` : `${whole}.${String(frac).padStart(2, "0").replace(/0$/, "")}`;
}

/** Parses a token amount typed by a user (e.g. "1,250.50") with parseUnits: never floats. */
export function parseAmount(input: string, decimals = TOKEN_DECIMALS): bigint | undefined {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return undefined;
  const frac = s.split(".")[1];
  if (frac && frac.length > decimals) return undefined;
  try {
    return parseUnits(s, decimals);
  } catch {
    return undefined;
  }
}

export function utf8Length(s: string): number {
  return new TextEncoder().encode(s).length;
}

export interface RecipientInput {
  address: string;
  label?: string;
  percent: string;
}

/** Form state of the split editor (pay now and schedule). */
export interface EditorState {
  name: string;
  amount: string;
  rows: RecipientInput[];
}

export const emptyRow = (): RecipientInput => ({ address: "", label: "", percent: "" });

export interface ValidationIssue {
  /** row index, or undefined for the whole form */
  row?: number;
  field: "name" | "address" | "percent" | "amount" | "recipients";
  message: string;
}

export interface ValidSplit {
  name: string;
  recipients: Address[];
  bps: number[];
  total: bigint;
  amounts: bigint[];
}

/**
 * Same rules as DivisoAllocation.validate + requirePayable, with plain-language messages.
 * `forbidden` are addresses that may not receive (the token and the Diviso contract).
 */
export function validateSplit(
  name: string,
  rows: RecipientInput[],
  totalInput: string,
  forbidden: { address: string; reason: string }[] = [],
): { ok: true; value: ValidSplit; issues: [] } | { ok: false; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  const nameLen = utf8Length(name.trim());
  if (nameLen === 0) issues.push({ field: "name", message: "Give this payment a name (e.g. “November payroll”)." });
  else if (nameLen > MAX_NAME_BYTES) issues.push({ field: "name", message: `Name is too long (${nameLen}/64 bytes).` });

  if (rows.length === 0) issues.push({ field: "recipients", message: "Add at least one recipient." });
  if (rows.length > MAX_RECIPIENTS)
    issues.push({ field: "recipients", message: `At most ${MAX_RECIPIENTS} recipients (you have ${rows.length}).` });

  const seen = new Map<string, number>();
  const recipients: Address[] = [];
  const bps: number[] = [];
  rows.forEach((r, i) => {
    const a = r.address.trim();
    if (!isAddress(a, { strict: false })) {
      issues.push({ row: i, field: "address", message: a ? "Not a valid 0x address." : "Enter an address." });
    } else {
      const addr = getAddress(a);
      if (addr === "0x0000000000000000000000000000000000000000")
        issues.push({ row: i, field: "address", message: "The zero address can't receive." });
      const f = forbidden.find((x) => x.address.toLowerCase() === addr.toLowerCase());
      if (f) issues.push({ row: i, field: "address", message: f.reason });
      const prev = seen.get(addr);
      if (prev !== undefined) issues.push({ row: i, field: "address", message: `Same address as row ${prev + 1}.` });
      else seen.set(addr, i);
      recipients.push(addr);
    }
    const b = percentToBps(r.percent);
    if (b === undefined) issues.push({ row: i, field: "percent", message: "Use a % between 0.01 and 100 (max 2 decimals)." });
    else if (b === 0) issues.push({ row: i, field: "percent", message: "Share must be more than 0%." });
    bps.push(b ?? 0);
  });
  const sum = bps.reduce((s, b) => s + b, 0);
  if (rows.length > 0 && bps.every((b) => b > 0) && sum !== 10_000)
    issues.push({ field: "recipients", message: `Shares add up to ${bpsToPercent(sum)}%, they must add up to exactly 100%.` });

  const total = parseAmount(totalInput);
  if (total === undefined) issues.push({ field: "amount", message: "Enter an amount like 250 or 1250.50 (max 6 decimals)." });
  else if (total === 0n) issues.push({ field: "amount", message: "Amount must be more than 0." });

  let amounts: bigint[] = [];
  if (total !== undefined && total > 0n && sum === 10_000) {
    amounts = splitAmounts(total, bps);
    const zero = amounts.findIndex((a) => a === 0n);
    if (zero >= 0)
      issues.push({ row: zero, field: "amount", message: "Amount is too small: this share would round to 0." });
  }

  if (issues.length) return { ok: false, issues };
  return { ok: true, value: { name: name.trim(), recipients, bps, total: total!, amounts }, issues: [] };
}
