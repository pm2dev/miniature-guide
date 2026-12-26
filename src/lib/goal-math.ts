import { diffDays, type ISODate } from "./dates";
import { occurrencesBetween, type Schedule } from "./schedule";

/** Whole percent saved, 0 to 100. Reaches 100 only when the goal is met. */
export function goalPercent(savedCents: number, targetCents: number): number {
  if (targetCents <= 0 || savedCents >= targetCents) return 100;
  return Math.max(0, Math.floor((savedCents / targetCents) * 100));
}

/**
 * What to put aside each payday to get there by the target date, rounded up to
 * a whole dollar. Null when there is no date, it has passed, or it is met.
 */
export function perPayday(
  goal: { targetCents: number; savedCents: number; targetDate: ISODate | null },
  schedules: Schedule[],
  today: ISODate,
): { cents: number; paydays: number } | null {
  const left = goal.targetCents - Math.max(0, goal.savedCents);
  if (left <= 0 || !goal.targetDate || diffDays(goal.targetDate, today) <= 0) return null;
  const dates = new Set(schedules.flatMap((s) => occurrencesBetween(s, today, goal.targetDate!)));
  if (!dates.size) return null;
  return { cents: Math.ceil(left / dates.size / 100) * 100, paydays: dates.size };
}
