/**
 * Due-time math for schedules. Times are chosen in the payer's LOCAL time zone and converted to unix seconds.
 *  - weekly / every 2 weeks keep the same local wall-clock time across DST changes (09:00 stays 09:00);
 *  - monthly keeps the start day, clamped to the last day of shorter months (Jan 31 → Feb 28/29 → Mar 31).
 */
export type Repeat = "once" | "weekly" | "biweekly" | "monthly";
export const MAX_PAYMENTS = 24;

export const REPEAT_LABEL: Record<Repeat, string> = {
  once: "One-off",
  weekly: "Weekly",
  biweekly: "Every 2 weeks",
  monthly: "Monthly",
};

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

/** The k-th due date (k = 0 is the start), in local time. */
export function nthDue(start: Date, repeat: Repeat, k: number): Date {
  const y = start.getFullYear();
  const m = start.getMonth();
  const d = start.getDate();
  const h = start.getHours();
  const min = start.getMinutes();
  switch (repeat) {
    case "once":
      return new Date(start.getTime());
    case "weekly":
      return new Date(y, m, d + 7 * k, h, min, 0, 0);
    case "biweekly":
      return new Date(y, m, d + 14 * k, h, min, 0, 0);
    case "monthly": {
      const target = new Date(y, m + k, 1); // normalises year rollover
      const day = Math.min(d, daysInMonth(target.getFullYear(), target.getMonth()));
      return new Date(target.getFullYear(), target.getMonth(), day, h, min, 0, 0);
    }
  }
}

/** All due dates. `count` is forced to 1 for one-off schedules. */
export function dueDates(start: Date, repeat: Repeat, count: number): Date[] {
  const n = repeat === "once" ? 1 : count;
  return Array.from({ length: n }, (_, k) => nthDue(start, repeat, k));
}

export function toUnixSeconds(d: Date): bigint {
  return BigInt(Math.floor(d.getTime() / 1000));
}

export interface ScheduleCheck {
  ok: boolean;
  message?: string;
  dueTimes: bigint[];
}

/** Same rules as DivisoScheduler._validateDueTimes, checked against `nowSeconds` (use the chain's latest block). */
export function checkDueTimes(dates: Date[], nowSeconds: bigint): ScheduleCheck {
  const dueTimes = dates.map(toUnixSeconds);
  if (dueTimes.length === 0 || dueTimes.length > MAX_PAYMENTS)
    return { ok: false, message: `Choose between 1 and ${MAX_PAYMENTS} payments.`, dueTimes };
  if (dueTimes.some((t) => Number.isNaN(Number(t)))) return { ok: false, message: "Pick a valid date and time.", dueTimes };
  if (dueTimes[0] < nowSeconds) return { ok: false, message: "The first payment can't be in the past.", dueTimes };
  for (let i = 1; i < dueTimes.length; i++)
    if (dueTimes[i] <= dueTimes[i - 1]) return { ok: false, message: "Payment times must increase.", dueTimes };
  return { ok: true, dueTimes };
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "local time";
  } catch {
    return "local time";
  }
}

/** Value for <input type="datetime-local"> in local time. */
export function toDatetimeLocalValue(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Parses <input type="datetime-local"> as LOCAL time (Date.parse would be ambiguous across engines). */
export function fromDatetimeLocalValue(v: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return undefined;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0, 0);
  return Number.isNaN(d.getTime()) ? undefined : d;
}
