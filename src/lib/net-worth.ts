import { balanceAt, type BalanceCheck, type BalanceTransaction } from "./balance";
import { addDays, diffDays, ymd, type ISODate } from "./dates";

export const RANGES = ["1M", "3M", "6M", "1Y", "ALL"] as const;
export type Range = (typeof RANGES)[number];

const RANGE_MONTHS: Record<Exclude<Range, "ALL">, number> = { "1M": 1, "3M": 3, "6M": 6, "1Y": 12 };

/** The first day a range covers, never before anything was recorded. */
export function rangeStart(range: Range, today: ISODate, earliest: ISODate): ISODate {
  if (range === "ALL") return earliest;
  const [y, m, d] = today.split("-").map(Number);
  const from = ymd(y, m - RANGE_MONTHS[range], d);
  return from < earliest ? earliest : from;
}

/** Evenly spaced dates from about `from` up to and including `to`, at most `max` of them. */
export function sampleDates(from: ISODate, to: ISODate, max = 90): ISODate[] {
  const days = Math.max(0, diffDays(to, from));
  const step = Math.max(1, Math.ceil(days / (max - 1)));
  const dates: ISODate[] = [];
  for (let n = days - (days % step); n >= 0; n -= step) dates.push(addDays(to, -n));
  // Keep the exact first day, so the change shown is for the whole range.
  if (days % step !== 0) dates.unshift(from);
  return dates;
}

export interface AccountLedger {
  id: string;
  startingBalanceCents: number;
  checks: BalanceCheck[];
  transactions: BalanceTransaction[];
}

/** Each account's balance at the end of each date. */
export function balanceSeries(ledgers: AccountLedger[], dates: ISODate[]): Map<string, number[]> {
  return new Map(
    ledgers.map((l) => [
      l.id,
      dates.map((d) => balanceAt(l.startingBalanceCents, l.checks, l.transactions, d)),
    ]),
  );
}

/** Adds the accounts' balances together, date by date. Debts are already negative. */
export function sumSeries(series: Iterable<number[]>, length: number): number[] {
  const total = new Array<number>(length).fill(0);
  for (const s of series) s.forEach((v, i) => (total[i] += v));
  return total;
}
