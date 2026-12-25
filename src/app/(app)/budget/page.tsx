import Link from "next/link";
import clsx from "clsx";
import { and, asc, eq, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { allocations, categories, paydays, transactions } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { endOfMonth, startOfMonth } from "@/lib/dates";
import { Card, CardHeader, EmptyState, LinkButton, Money, PageHeader, Rows } from "@/components/ui";

export const metadata = { title: "Spending money" };

export default async function BudgetPage() {
  const ctx = await requireContext();
  const [cats, assignedRows, spentRows] = await Promise.all([
    db
      .select()
      .from(categories)
      .where(and(eq(categories.householdId, ctx.householdId), eq(categories.archived, false)))
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
    db
      .select({
        categoryId: allocations.categoryId,
        cents: sql<number>`sum(${allocations.amountCents})`.mapWith(Number),
      })
      .from(allocations)
      .innerJoin(paydays, and(eq(paydays.id, allocations.paydayId), eq(paydays.householdId, ctx.householdId)))
      .where(and(eq(allocations.householdId, ctx.householdId), lte(paydays.date, ctx.today)))
      .groupBy(allocations.categoryId),
    db
      .select({
        categoryId: transactions.categoryId,
        cents: sql<number>`sum(${transactions.amountCents})`.mapWith(Number),
        monthCents:
          sql<number>`coalesce(sum(${transactions.amountCents}) filter (where ${transactions.date} between ${startOfMonth(ctx.today)} and ${endOfMonth(ctx.today)}), 0)`.mapWith(
            Number,
          ),
        /** Transfers and debt payments do not need a category. */
        count: sql<number>`count(*) filter (where ${transactions.transferId} is null)`.mapWith(Number),
      })
      .from(transactions)
      .where(eq(transactions.householdId, ctx.householdId))
      .groupBy(transactions.categoryId),
  ]);

  const assignedBy = new Map(assignedRows.map((r) => [r.categoryId, r.cents]));
  const spentBy = new Map(spentRows.map((r) => [r.categoryId, r]));
  const envelopes = cats.map((c) => {
    const assigned = assignedBy.get(c.id) ?? 0;
    // Money out is stored as a negative number.
    const spent = 0 - (spentBy.get(c.id)?.cents ?? 0);
    const spentThisMonth = 0 - (spentBy.get(c.id)?.monthCents ?? 0);
    return { ...c, assigned, spent, spentThisMonth, available: assigned - spent };
  });
  const groups = [...new Set(envelopes.map((e) => e.groupName))];
  const total = envelopes.reduce((n, e) => n + e.available, 0);
  const anyAssigned = envelopes.some((e) => e.assigned !== 0);
  const anySpent = envelopes.some((e) => e.spent !== 0);
  const uncategorised = spentBy.get(null)?.count ?? 0;

  return (
    <>
      <PageHeader title="Spending money" subtitle="What is left to spend in each category." />

      {!anyAssigned ? (
        <div className="mb-5">
          <EmptyState title="No money assigned yet" action={<LinkButton href="/paydays">Go to paydays</LinkButton>}>
            You give money to categories on a payday&apos;s plan. Once that payday arrives, the money shows up here.
          </EmptyState>
        </div>
      ) : null}

      {anyAssigned || anySpent ? (
        <div className="space-y-5">
          <Card className="p-4 sm:p-5">
            <p className="text-sm font-medium text-slate-500">
              {total < 0 ? "Overspent across categories" : "Available across categories"}
            </p>
            <p
              className={clsx(
                "tabular text-4xl font-bold tracking-tight",
                total < 0 ? "text-red-600" : "text-slate-900",
              )}
            >
              <Money cents={total} />
            </p>
          </Card>

          {groups.map((group) => (
            <Card key={group} className="overflow-hidden">
              <CardHeader title={group} />
              <Rows className="mt-2">
                {envelopes
                  .filter((e) => e.groupName === group)
                  .map((e) => {
                    const over = e.available < 0;
                    const pct =
                      e.assigned > 0 ? Math.min(100, Math.max(0, (e.spent / e.assigned) * 100)) : e.spent > 0 ? 100 : 0;
                    return (
                      <li key={e.id}>
                        <Link href={`/transactions?category=${e.id}`} className="block px-4 py-3 hover:bg-slate-50 sm:px-5">
                          <div className="flex items-start justify-between gap-3">
                            <p className="min-w-0 truncate font-semibold text-slate-900">{e.name}</p>
                            <p className={clsx("shrink-0 text-right font-bold", over ? "text-red-600" : "text-slate-900")}>
                              <Money cents={e.available} />
                              <span className={clsx("block text-xs font-medium", over ? "text-red-600" : "text-slate-500")}>
                                {over ? "Overspent" : "Available"}
                              </span>
                            </p>
                          </div>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                            <div className={clsx("h-full", over ? "bg-red-500" : "bg-brand-500")} style={{ width: `${pct}%` }} />
                          </div>
                          <p className="mt-1.5 text-sm text-slate-500">
                            <Money cents={e.spent} /> spent of <Money cents={e.assigned} /> assigned ·{" "}
                            <Money cents={e.spentThisMonth} /> this month
                          </p>
                        </Link>
                      </li>
                    );
                  })}
              </Rows>
            </Card>
          ))}
        </div>
      ) : null}

      {uncategorised ? (
        <Link
          href="/transactions?category=none"
          className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-brand-700"
        >
          {uncategorised === 1 ? "1 transaction is" : `${uncategorised} transactions are`} uncategorised ›
        </Link>
      ) : null}
    </>
  );
}
