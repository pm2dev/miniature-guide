import type { ISODate } from "./dates";

export interface BalanceCheck {
  date: ISODate;
  balanceCents: number;
  checkedAt: Date;
}
export interface BalanceTransaction {
  date: ISODate;
  amountCents: number;
  source: "manual" | "csv" | "plaid";
  createdAt: Date;
}

/**
 * True when a transaction is not yet part of a checked balance. Same-day ones
 * count only if they were typed in after the check: a file or bank sync may
 * bring in things the checked balance already had. getAccounts in
 * ./accounts.ts applies this same rule in SQL.
 */
export function isAfterCheck(t: BalanceTransaction, check: BalanceCheck): boolean {
  if (t.date !== check.date) return t.date > check.date;
  return t.source === "manual" && t.createdAt > check.checkedAt;
}

/**
 * The balance at the end of `date`. Works forward from the latest check on or
 * before it, or backward from the first check after it. With no checks at all,
 * works forward from the starting balance.
 */
export function balanceAt(
  startingBalanceCents: number,
  checks: BalanceCheck[],
  transactions: BalanceTransaction[],
  date: ISODate,
): number {
  const sum = (keep: (t: BalanceTransaction) => boolean) =>
    transactions.reduce((n, t) => (keep(t) ? n + t.amountCents : n), 0);
  if (checks.length === 0) return startingBalanceCents + sum((t) => t.date <= date);

  const sorted = [...checks].sort((a, b) => (a.date < b.date ? -1 : 1));
  const before = sorted.filter((c) => c.date <= date).at(-1);
  if (before) return before.balanceCents + sum((t) => t.date <= date && isAfterCheck(t, before));
  const first = sorted[0];
  return first.balanceCents - sum((t) => t.date > date && !isAfterCheck(t, first));
}
