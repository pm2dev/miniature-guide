import "server-only";
import { and, asc, eq, min, sql } from "drizzle-orm";
import { db } from "@/db";
import { allocations, categories, paydays, transactions } from "@/db/schema";
import { iconFor } from "./category-icon";
import { endOfMonth, startOfMonth, type ISODate } from "./dates";

export interface Envelope {
  id: string;
  name: string;
  groupName: string;
  icon: string;
  archived: boolean;
  /** Given to it on paydays in the month. */
  assignedCents: number;
  /** The part of assignedCents from paydays that have not arrived yet. */
  comingCents: number;
  /** Spent in the month. */
  spentCents: number;
  /** Assigned minus spent since budgeting began, so unspent money carries over. */
  availableCents: number;
}

/** Every category for the month holding `month`, in the household's order. */
export async function getEnvelopes(householdId: string, month: ISODate, today: ISODate): Promise<Envelope[]> {
  const from = startOfMonth(month);
  const to = endOfMonth(month);
  // In the current month, money from a payday that has not come yet is not available.
  const arrived = from <= today && today <= to ? today : to;
  const cents = (q: ReturnType<typeof sql>) => sql<number>`coalesce(${q}, 0)`.mapWith(Number);
  // Spending from before the first payday that was planned had no money assigned to it. Uploading
  // old transactions would otherwise leave every category deep in the red.
  const [first] = await db
    .select({ date: min(paydays.date) })
    .from(allocations)
    .innerJoin(paydays, and(eq(paydays.id, allocations.paydayId), eq(paydays.householdId, householdId)))
    .where(eq(allocations.householdId, householdId));
  const began = first?.date ?? from;
  const [cats, assigned, spent] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(eq(categories.householdId, householdId))
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
    db
      .select({
        categoryId: allocations.categoryId,
        month: cents(sql`sum(${allocations.amountCents}) filter (where ${paydays.date} between ${from} and ${to})`),
        coming: cents(
          sql`sum(${allocations.amountCents}) filter (where ${paydays.date} > ${arrived} and ${paydays.date} <= ${to})`,
        ),
        total: cents(sql`sum(${allocations.amountCents}) filter (where ${paydays.date} <= ${arrived})`),
      })
      .from(allocations)
      .innerJoin(paydays, and(eq(paydays.id, allocations.paydayId), eq(paydays.householdId, householdId)))
      .where(eq(allocations.householdId, householdId))
      .groupBy(allocations.categoryId),
    db
      .select({
        categoryId: transactions.categoryId,
        month: cents(sql`sum(${transactions.amountCents}) filter (where ${transactions.date} between ${from} and ${to})`),
        total: cents(sql`sum(${transactions.amountCents}) filter (where ${transactions.date} between ${began} and ${to})`),
      })
      .from(transactions)
      .where(eq(transactions.householdId, householdId))
      .groupBy(transactions.categoryId),
  ]);
  const assignedBy = new Map(assigned.map((r) => [r.categoryId, r]));
  const spentBy = new Map(spent.map((r) => [r.categoryId, r]));
  return cats.map((c) => {
    const a = assignedBy.get(c.id);
    const s = spentBy.get(c.id);
    return {
      id: c.id,
      name: c.name,
      groupName: c.groupName,
      icon: iconFor(c.name, c.icon),
      archived: c.archived,
      assignedCents: a?.month ?? 0,
      comingCents: a?.coming ?? 0,
      // Money out is stored as a negative number.
      spentCents: 0 - (s?.month ?? 0),
      availableCents: (a?.total ?? 0) + (s?.total ?? 0),
    };
  });
}
