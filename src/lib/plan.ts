import "server-only";
import { and, asc, eq, gte, inArray, isNull, lte, notExists, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  allocations,
  billOccurrences,
  bills,
  categories,
  incomeSources,
  paydays,
} from "@/db/schema";
import { addDays, type ISODate } from "./dates";
import { occurrencesBetween } from "./schedule";
import { assignOccurrences } from "./assign";

/** How far back and ahead we keep concrete paydays and due dates. */
const PAST_DAYS = 45;
const FUTURE_DAYS = 120;

/**
 * Makes sure concrete payday rows and bill due-date rows exist for the window
 * around today. Safe to call on every page load: it only inserts what is
 * missing and never touches rows the user has edited.
 */
export async function syncSchedule(householdId: string, today: ISODate): Promise<void> {
  const from = addDays(today, -PAST_DAYS);
  const to = addDays(today, FUTURE_DAYS);

  const [sources, activeBills] = await Promise.all([
    db
      .select()
      .from(incomeSources)
      .where(and(eq(incomeSources.householdId, householdId), eq(incomeSources.active, true))),
    db.select().from(bills).where(and(eq(bills.householdId, householdId), eq(bills.active, true))),
  ]);

  const paydayRows = sources.flatMap((s) =>
    occurrencesBetween(s, from, to).map((date) => ({
      householdId,
      incomeSourceId: s.id,
      name: s.name,
      date,
      amountCents: s.amountCents,
    })),
  );
  if (paydayRows.length) await db.insert(paydays).values(paydayRows).onConflictDoNothing();

  const occurrenceRows = activeBills.flatMap((b) =>
    occurrencesBetween(b, from, to).map((dueDate) => ({
      householdId,
      billId: b.id,
      dueDate,
      amountCents: b.amountCents,
    })),
  );
  if (occurrenceRows.length) await db.insert(billOccurrences).values(occurrenceRows).onConflictDoNothing();
}

/**
 * Call after a bill's amount, schedule or active flag changes. Drops its
 * untouched future due dates (not paid, not skipped, not moved, amount not edited) so
 * syncSchedule rebuilds them from the new settings, then rebuilds them.
 */
export async function resyncBill(householdId: string, billId: string, today: ISODate): Promise<void> {
  await db
    .delete(billOccurrences)
    .where(
      and(
        eq(billOccurrences.householdId, householdId),
        eq(billOccurrences.billId, billId),
        eq(billOccurrences.status, "due"),
        eq(billOccurrences.amountOverridden, false),
        isNull(billOccurrences.paydayId), // keep bills the user moved to another payday
        gte(billOccurrences.dueDate, today),
      ),
    );
  await syncSchedule(householdId, today);
}

/**
 * Call after an income source's amount, schedule or active flag changes. Drops
 * its future paydays that carry no plan yet (no allocations, amount not
 * edited), then rebuilds them from the new settings.
 */
export async function resyncIncomeSource(
  householdId: string,
  incomeSourceId: string,
  today: ISODate,
): Promise<void> {
  await db.delete(paydays).where(
    and(
      eq(paydays.householdId, householdId),
      eq(paydays.incomeSourceId, incomeSourceId),
      eq(paydays.amountOverridden, false),
      gte(paydays.date, today),
      notExists(db.select({ x: sql`1` }).from(allocations).where(eq(allocations.paydayId, paydays.id))),
    ),
  );
  await syncSchedule(householdId, today);
}

export interface PlanBill {
  id: string;
  billId: string;
  name: string;
  kind: "bill" | "subscription";
  autopay: boolean;
  dueDate: ISODate;
  amountCents: number;
  status: "due" | "paid" | "skipped";
  paidOn: ISODate | null;
  /** Non-null when the user moved this bill to a specific payday. */
  paydayId: string | null;
}

export interface PlanAllocation {
  id: string;
  categoryId: string;
  categoryName: string;
  amountCents: number;
}

export interface PaydayPlan {
  id: string;
  name: string;
  date: ISODate;
  /** Day before the next payday, or null for the last known payday. */
  periodEnd: ISODate | null;
  amountCents: number;
  note: string | null;
  bills: PlanBill[];
  allocations: PlanAllocation[];
  billsCents: number;
  paidCents: number;
  allocatedCents: number;
  /** Paycheck minus bills minus other jobs. Negative means over-assigned. */
  leftCents: number;
}

/**
 * Loads every payday in [from, to] with the bills it pays for and the other
 * jobs its dollars were given. Skipped bills are left out of totals.
 */
export async function getPlans(
  householdId: string,
  from: ISODate,
  to: ISODate,
): Promise<{ plans: PaydayPlan[]; unassigned: PlanBill[] }> {
  const paydayRows = await db
    .select()
    .from(paydays)
    .where(and(eq(paydays.householdId, householdId), gte(paydays.date, from), lte(paydays.date, to)))
    .orderBy(asc(paydays.date), asc(paydays.createdAt));

  const [occRows, allocRows] = await Promise.all([
    db
      .select({
        id: billOccurrences.id,
        billId: billOccurrences.billId,
        name: bills.name,
        kind: bills.kind,
        autopay: bills.autopay,
        dueDate: billOccurrences.dueDate,
        amountCents: billOccurrences.amountCents,
        status: billOccurrences.status,
        paidOn: billOccurrences.paidOn,
        paydayId: billOccurrences.paydayId,
      })
      .from(billOccurrences)
      .innerJoin(bills, eq(bills.id, billOccurrences.billId))
      .where(
        and(
          eq(billOccurrences.householdId, householdId),
          gte(billOccurrences.dueDate, addDays(from, -PAST_DAYS)),
          lte(billOccurrences.dueDate, addDays(to, FUTURE_DAYS)),
        ),
      )
      .orderBy(asc(billOccurrences.dueDate), asc(bills.name)),
    paydayRows.length
      ? db
          .select({
            id: allocations.id,
            paydayId: allocations.paydayId,
            categoryId: allocations.categoryId,
            categoryName: categories.name,
            amountCents: allocations.amountCents,
          })
          .from(allocations)
          .innerJoin(categories, eq(categories.id, allocations.categoryId))
          .where(
            and(
              eq(allocations.householdId, householdId),
              inArray(
                allocations.paydayId,
                paydayRows.map((p) => p.id),
              ),
            ),
          )
          .orderBy(asc(categories.sortOrder), asc(categories.name))
      : Promise.resolve([]),
  ]);

  const ids = new Set(paydayRows.map((p) => p.id));
  // A bill is in scope when it was moved onto a loaded payday, or its due date
  // falls inside the loaded range and it was not moved elsewhere.
  const inScope = occRows.filter((o) =>
    o.paydayId ? ids.has(o.paydayId) : o.dueDate >= from && o.dueDate <= to,
  );
  const { byPayday, unassigned } = assignOccurrences(paydayRows, inScope);

  const plans = paydayRows.map((p, i): PaydayPlan => {
    const billsForPayday = (byPayday.get(p.id) ?? []).filter((b) => b.status !== "skipped");
    const allocs = allocRows.filter((a) => a.paydayId === p.id);
    const billsCents = billsForPayday.reduce((s, b) => s + b.amountCents, 0);
    const paidCents = billsForPayday.filter((b) => b.status === "paid").reduce((s, b) => s + b.amountCents, 0);
    const allocatedCents = allocs.reduce((s, a) => s + a.amountCents, 0);
    const next = paydayRows.slice(i + 1).find((n) => n.date > p.date);
    return {
      id: p.id,
      name: p.name,
      date: p.date,
      periodEnd: next ? addDays(next.date, -1) : null,
      amountCents: p.amountCents,
      note: p.note,
      bills: billsForPayday,
      allocations: allocs.map(({ id, categoryId, categoryName, amountCents }) => ({
        id,
        categoryId,
        categoryName,
        amountCents,
      })),
      billsCents,
      paidCents,
      allocatedCents,
      leftCents: p.amountCents - billsCents - allocatedCents,
    };
  });

  return { plans, unassigned: unassigned.filter((b) => b.status !== "skipped") };
}

/**
 * The standard window pages use: far enough back to include the current pay
 * period, far enough ahead to plan the next few paydays.
 */
export async function getPlanWindow(householdId: string, today: ISODate) {
  await syncSchedule(householdId, today);
  return getPlans(householdId, addDays(today, -PAST_DAYS), addDays(today, FUTURE_DAYS));
}

/** The payday whose period contains today (the most recent one), if any. */
export function currentPlan(plans: PaydayPlan[], today: ISODate): PaydayPlan | null {
  let found: PaydayPlan | null = null;
  for (const p of plans) if (p.date <= today) found = p;
  return found;
}

/** The next payday strictly after today, if any. */
export function nextPlan(plans: PaydayPlan[], today: ISODate): PaydayPlan | null {
  return plans.find((p) => p.date > today) ?? null;
}
