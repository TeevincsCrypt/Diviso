import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkDueTimes, dueDates, fromDatetimeLocalValue, nthDue, toDatetimeLocalValue, toUnixSeconds } from "./schedule";

// Run these in a zone with DST so the wall-clock behaviour is actually exercised.
const prevTz = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "America/New_York";
});
afterAll(() => {
  process.env.TZ = prevTz;
});

const local = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min);
const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];

describe("monthly with end-of-month clamping", () => {
  it("Jan 31 → Feb 28 → Mar 31 → Apr 30", () => {
    const dates = dueDates(local(2027, 1, 31), "monthly", 4);
    expect(dates.map(ymd)).toEqual([
      [2027, 1, 31, 9, 0],
      [2027, 2, 28, 9, 0],
      [2027, 3, 31, 9, 0],
      [2027, 4, 30, 9, 0],
    ]);
  });
  it("leap year: Jan 30 → Feb 29 (2028)", () => {
    expect(ymd(nthDue(local(2028, 1, 30), "monthly", 1))).toEqual([2028, 2, 29, 9, 0]);
  });
  it("rolls over the year", () => {
    expect(ymd(nthDue(local(2026, 12, 15), "monthly", 2))).toEqual([2027, 2, 15, 9, 0]);
  });
  it("24 monthly payments stay strictly increasing", () => {
    const d = dueDates(local(2026, 12, 31, 23, 30), "monthly", 24).map(toUnixSeconds);
    for (let i = 1; i < d.length; i++) expect(d[i] > d[i - 1]).toBe(true);
  });
});

describe("weekly across DST (America/New_York)", () => {
  it("keeps 09:00 local time when clocks spring forward (2027-03-14)", () => {
    const dates = dueDates(local(2027, 3, 8), "weekly", 3);
    expect(dates.map(ymd)).toEqual([
      [2027, 3, 8, 9, 0],
      [2027, 3, 15, 9, 0],
      [2027, 3, 22, 9, 0],
    ]);
    // so the UTC gap across the change is 7 days minus 1 hour
    expect(Number(toUnixSeconds(dates[1]) - toUnixSeconds(dates[0]))).toBe(7 * 86400 - 3600);
  });
  it("keeps 09:00 local time when clocks fall back (2027-11-07)", () => {
    const dates = dueDates(local(2027, 11, 1), "biweekly", 2);
    expect(dates.map(ymd)[1]).toEqual([2027, 11, 15, 9, 0]);
    expect(Number(toUnixSeconds(dates[1]) - toUnixSeconds(dates[0]))).toBe(14 * 86400 + 3600);
  });
  it("a non-existent local time (02:30 on spring-forward day) still yields increasing times", () => {
    const d = dueDates(local(2027, 3, 7, 2, 30), "weekly", 3).map(toUnixSeconds);
    expect(d[1] > d[0] && d[2] > d[1]).toBe(true);
  });
});

describe("checkDueTimes (contract rules)", () => {
  it("one-off is a single payment", () => {
    expect(dueDates(local(2027, 1, 1), "once", 10)).toHaveLength(1);
  });
  it("rejects past, too many, and accepts valid", () => {
    const start = local(2027, 1, 1);
    const now = toUnixSeconds(start);
    expect(checkDueTimes(dueDates(start, "weekly", 3), now).ok).toBe(true);
    expect(checkDueTimes(dueDates(start, "weekly", 3), now + 1n).message).toMatch(/past/);
    expect(checkDueTimes(dueDates(start, "weekly", 25), now).message).toMatch(/between 1 and 24/);
    expect(checkDueTimes([], now).ok).toBe(false);
  });
});

describe("datetime-local round trip is local time", () => {
  it("parses and formats", () => {
    const d = fromDatetimeLocalValue("2027-03-14T09:05")!;
    expect(ymd(d)).toEqual([2027, 3, 14, 9, 5]);
    expect(toDatetimeLocalValue(d)).toBe("2027-03-14T09:05");
    expect(fromDatetimeLocalValue("nope")).toBeUndefined();
  });
});
