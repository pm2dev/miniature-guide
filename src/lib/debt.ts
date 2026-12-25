import { ymd, type ISODate } from "./dates";
import type { DebtStrategy } from "@/db/schema";

export interface PayoffDebt {
  id: string;
  /** What is owed now, positive cents. */
  owedCents: number;
  /** Yearly rate in hundredths of a percent; null counts as no interest. */
  aprBps: number | null;
  /** The regular payment each month. */
  monthlyPaymentCents: number;
}

export interface PayoffPlan {
  /** Months until everything is paid, or null when these payments never clear it. */
  months: number | null;
  /** Interest paid along the way. Meaningless when months is null. */
  interestCents: number;
  /** Month number each debt is cleared, by debt id. Missing when it never is. */
  paidOffIn: Map<string, number>;
  /** Debt ids in the order extra money goes to them. */
  order: string[];
}

/** 50 years. Anything longer is reported as never. */
const MAX_MONTHS = 600;

/** The order extra money goes to debts. */
export function payoffOrder<D extends PayoffDebt>(debts: D[], strategy: DebtStrategy): D[] {
  const bySize = (a: D, b: D) => a.owedCents - b.owedCents;
  const byRate = (a: D, b: D) => (b.aprBps ?? 0) - (a.aprBps ?? 0);
  return debts
    .filter((d) => d.owedCents > 0)
    .sort((a, b) => (strategy === "snowball" ? bySize(a, b) || byRate(a, b) : byRate(a, b) || bySize(a, b)));
}

/**
 * Plays the debts forward month by month: interest is added, each debt gets
 * its regular payment, then whatever is left of the monthly total goes to the
 * first unpaid debt in order. With `rollOver` a cleared debt's payment moves
 * on to the next one; without it, only the regular payments are made.
 */
export function planPayoff(
  debts: PayoffDebt[],
  { strategy, extraCents, rollOver = true }: { strategy: DebtStrategy; extraCents: number; rollOver?: boolean },
): PayoffPlan {
  const ordered = payoffOrder(debts, strategy).map((d) => ({ ...d }));
  const monthlyTotal = ordered.reduce((n, d) => n + d.monthlyPaymentCents, 0) + extraCents;
  const paidOffIn = new Map<string, number>();
  let interestCents = 0;
  let month = 0;

  while (ordered.some((d) => d.owedCents > 0) && month < MAX_MONTHS) {
    month++;
    let pool = monthlyTotal;
    for (const d of ordered) {
      if (d.owedCents <= 0) continue;
      const interest = Math.round((d.owedCents * (d.aprBps ?? 0)) / 10_000 / 12);
      interestCents += interest;
      d.owedCents += interest;
      const paid = Math.min(d.owedCents, d.monthlyPaymentCents);
      d.owedCents -= paid;
      pool -= paid;
    }
    if (rollOver) {
      for (const d of ordered) {
        const paid = Math.min(d.owedCents, pool);
        d.owedCents -= paid;
        pool -= paid;
      }
    }
    for (const d of ordered) if (d.owedCents === 0 && !paidOffIn.has(d.id)) paidOffIn.set(d.id, month);
  }

  return {
    months: ordered.every((d) => d.owedCents === 0) ? month : null,
    interestCents,
    paidOffIn,
    order: ordered.map((d) => d.id),
  };
}

/** Share of a debt paid so far, 0 to 100. Owing more than at the start is 0. */
export function percentPaid(owedCents: number, startCents: number): number {
  if (owedCents <= 0) return 100;
  if (startCents <= 0) return 0;
  return Math.min(100, Math.max(0, ((startCents - owedCents) / startCents) * 100));
}

/** "Mar 2028", the month that is `months` after today's. */
export function monthLabel(today: ISODate, months: number): string {
  const [y, m] = today.split("-").map(Number);
  const [yy, mm] = ymd(y, m + months, 1).split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", year: "numeric" }).format(
    new Date(Date.UTC(yy, mm - 1, 1)),
  );
}

/** 14 → "1 year 2 months". */
export function monthsText(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  const parts = [y ? `${y} ${y === 1 ? "year" : "years"}` : "", m ? `${m} ${m === 1 ? "month" : "months"}` : ""];
  return parts.filter(Boolean).join(" ") || "0 months";
}
