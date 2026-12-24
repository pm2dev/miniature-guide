/**
 * Calendar-date helpers. Dates are "YYYY-MM-DD" strings everywhere, so they
 * never shift across timezones. Do not pass these through `new Date(str)`
 * in local time; use the helpers here.
 */

export type ISODate = string;

const DAY_MS = 86_400_000;

export function toUTC(d: ISODate): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function fromUTC(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function isISODate(s: unknown): s is ISODate {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(toUTC(s).getTime());
}

export function addDays(d: ISODate, n: number): ISODate {
  return fromUTC(new Date(toUTC(d).getTime() + n * DAY_MS));
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((toUTC(a).getTime() - toUTC(b).getTime()) / DAY_MS);
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

/** Builds a date, clamping the day to the month's length (31 → Feb 28). */
export function ymd(year: number, month1: number, day: number): ISODate {
  const zero = year * 12 + (month1 - 1);
  const y = Math.floor(zero / 12);
  const m = (zero % 12) + 1;
  const d = Math.min(Math.max(day, 1), daysInMonth(y, m));
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Today's calendar date in the given IANA timezone. */
export function todayISO(timezone = "America/New_York"): ISODate {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return fromUTC(new Date());
  }
}

export function startOfMonth(d: ISODate): ISODate {
  return d.slice(0, 8) + "01";
}

export function endOfMonth(d: ISODate): ISODate {
  const [y, m] = d.split("-").map(Number);
  return ymd(y, m, 31);
}

/** "Fri, Jan 2" (adds the year when it differs from `today`'s year). */
export function formatDate(d: ISODate, opts: { weekday?: boolean; year?: boolean } = {}): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(opts.weekday === false ? {} : { weekday: "short" }),
    ...(opts.year ? { year: "numeric" } : {}),
  }).format(toUTC(d));
}

/** "today", "tomorrow", "in 5 days", "3 days ago". */
export function relativeDays(d: ISODate, today: ISODate): string {
  const n = diffDays(d, today);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
