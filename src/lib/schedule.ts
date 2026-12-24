import { addDays, diffDays, ymd, type ISODate } from "./dates";
import type { Frequency } from "@/db/schema";

export interface Schedule {
  frequency: Frequency;
  /** First date on the schedule. Nothing occurs before it. */
  anchorDate: ISODate;
  /** Semimonthly only: second day of month, 31 = last day. */
  secondDay?: number | null;
  /** Nothing occurs after it. */
  endDate?: ISODate | null;
}

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  once: "One time",
  weekly: "Every week",
  biweekly: "Every 2 weeks",
  semimonthly: "Twice a month",
  monthly: "Every month",
  quarterly: "Every 3 months",
  semiannual: "Every 6 months",
  yearly: "Every year",
};

const MONTH_STEP: Partial<Record<Frequency, number>> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  yearly: 12,
};

/** All dates on the schedule within [from, to], inclusive, ascending. */
export function occurrencesBetween(s: Schedule, from: ISODate, to: ISODate): ISODate[] {
  const start = from < s.anchorDate ? s.anchorDate : from;
  const end = s.endDate && s.endDate < to ? s.endDate : to;
  if (start > end) return [];
  const out: ISODate[] = [];
  const [ay, am, ad] = s.anchorDate.split("-").map(Number);

  if (s.frequency === "once") {
    if (s.anchorDate >= start && s.anchorDate <= end) out.push(s.anchorDate);
    return out;
  }

  if (s.frequency === "weekly" || s.frequency === "biweekly") {
    const step = s.frequency === "weekly" ? 7 : 14;
    const n0 = Math.max(0, Math.ceil(diffDays(start, s.anchorDate) / step));
    for (let d = addDays(s.anchorDate, n0 * step); d <= end; d = addDays(d, step)) out.push(d);
    return out;
  }

  const [sy, sm] = start.split("-").map(Number);
  const monthsFromAnchor = (sy - ay) * 12 + (sm - am);

  if (s.frequency === "semimonthly") {
    const days = [...new Set([ad, s.secondDay ?? (ad <= 15 ? ad + 15 : ad - 15)])].sort((a, b) => a - b);
    for (let k = Math.max(0, monthsFromAnchor); ; k++) {
      const first = ymd(ay, am + k, 1);
      if (first > end) break;
      for (const day of days) {
        const d = ymd(ay, am + k, day);
        if (d >= start && d <= end && !out.includes(d)) out.push(d);
      }
    }
    return out;
  }

  const step = MONTH_STEP[s.frequency]!;
  for (let k = Math.max(0, Math.floor(monthsFromAnchor / step)); ; k++) {
    const d = ymd(ay, am + k * step, ad);
    if (d > end) break;
    if (d >= start) out.push(d);
  }
  return out;
}

/** The first date on the schedule on or after `from`, or null if it has ended. */
export function nextOccurrence(s: Schedule, from: ISODate): ISODate | null {
  return occurrencesBetween(s, from, addDays(from, 366 * 2))[0] ?? null;
}

/** What a recurring amount costs per month, on average. One-time items are 0. */
export function monthlyEquivalentCents(amountCents: number, frequency: Frequency): number {
  switch (frequency) {
    case "weekly":
      return Math.round((amountCents * 52) / 12);
    case "biweekly":
      return Math.round((amountCents * 26) / 12);
    case "semimonthly":
      return amountCents * 2;
    case "monthly":
      return amountCents;
    case "quarterly":
      return Math.round(amountCents / 3);
    case "semiannual":
      return Math.round(amountCents / 6);
    case "yearly":
      return Math.round(amountCents / 12);
    case "once":
      return 0;
  }
}
