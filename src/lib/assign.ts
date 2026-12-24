import type { ISODate } from "./dates";

export interface PaydayLike {
  id: string;
  date: ISODate;
}
export interface OccurrenceLike {
  id: string;
  dueDate: ISODate;
  /** Explicit payday chosen by the user, if any. */
  paydayId: string | null;
}

/**
 * Decides which payday pays for each bill occurrence.
 *
 * Rule: a bill is paid from the last payday on or before its due date, because
 * that is the money you have in hand when it comes due. The user can override
 * this by moving a bill to another payday (occurrence.paydayId).
 *
 * Returns a map of paydayId → occurrences, plus the occurrences that fall
 * before the first known payday (`unassigned`).
 */
export function assignOccurrences<P extends PaydayLike, O extends OccurrenceLike>(
  paydays: P[],
  occurrences: O[],
): { byPayday: Map<string, O[]>; unassigned: O[] } {
  const sorted = [...paydays].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const byPayday = new Map<string, O[]>(sorted.map((p) => [p.id, []]));
  const unassigned: O[] = [];

  for (const occ of occurrences) {
    if (occ.paydayId && byPayday.has(occ.paydayId)) {
      byPayday.get(occ.paydayId)!.push(occ);
      continue;
    }
    // Last payday with date <= dueDate (binary search).
    let lo = 0;
    let hi = sorted.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid].date <= occ.dueDate) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (found === -1) unassigned.push(occ);
    else byPayday.get(sorted[found].id)!.push(occ);
  }

  const byDue = (a: O, b: O) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0);
  for (const list of byPayday.values()) list.sort(byDue);
  unassigned.sort(byDue);
  return { byPayday, unassigned };
}
