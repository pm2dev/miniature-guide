import type { ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { isRealDate } from "@/lib/csv";
import { requireContext } from "@/lib/auth";
import { monthName, periodStart } from "@/lib/cash-flow";
import { iconFor } from "@/lib/category-icon";
import { addDays, endOfMonth, formatDate, startOfMonth } from "@/lib/dates";
import { getEnvelopes, type Envelope } from "@/lib/envelopes";
import { getPlans, syncSchedule } from "@/lib/plan";
import { Card, IconTile, LinkButton, Meter, Money, PageHeader, PeriodNav } from "@/components/ui";

export const metadata = { title: "Budget" };

/** Paydays are laid out this many months ahead (see FUTURE_DAYS in src/lib/plan.ts). */
const MONTHS_AHEAD = 3;

/** Name, three amounts, and a bar. Phones leave out the middle amount, which the bar shows. */
const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_4.75rem_5.5rem] items-center gap-x-2 sm:gap-x-3 px-4 sm:grid-cols-[minmax(0,1fr)_6.5rem_6.5rem_6.5rem] sm:px-5";

function Section({
  title,
  columns,
  totals,
  children,
}: {
  title: string;
  columns: [string, string, string];
  totals: [number, number, number];
  children: ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <div className={clsx(COLUMNS, "border-b border-slate-100 bg-slate-50 py-2.5")}>
        <h2 className="truncate font-semibold text-slate-900">{title}</h2>
        {columns.map((c, i) => (
          <p key={c} className={clsx("text-right text-xs font-medium text-slate-500", i === 1 && "hidden sm:block")}>
            {c}
            <Money cents={totals[i]} className="block text-sm font-semibold text-slate-700" />
          </p>
        ))}
      </div>
      <ul className="divide-y divide-slate-100">{children}</ul>
    </Card>
  );
}

function CategoryRow({ e, href }: { e: Envelope; href: string }) {
  const over = e.availableCents < 0;
  // What there was to spend this month, including what carried over.
  const pot = e.availableCents + e.spentCents;
  const percent = e.spentCents <= 0 ? 0 : pot > 0 ? (e.spentCents / pot) * 100 : 100;
  return (
    <li>
      <Link href={href} className={clsx(COLUMNS, "min-h-15 py-2.5 hover:bg-slate-50")}>
        <span className="flex min-w-0 items-center gap-2 sm:gap-3">
          <IconTile icon={e.icon} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 leading-snug font-medium text-slate-900">{e.name}</span>
            {e.comingCents > 0 ? (
              <span className="block truncate text-xs text-slate-500">
                <Money cents={e.comingCents} /> still to come
              </span>
            ) : null}
          </span>
        </span>
        <Money cents={e.assignedCents} className="text-right text-sm text-slate-600 sm:text-[15px]" />
        <Money cents={e.spentCents} className="hidden text-right text-[15px] text-slate-600 sm:block" />
        <Money
          cents={e.availableCents}
          className={clsx(
            "justify-self-end rounded-full px-2 py-0.5 text-right text-sm font-semibold sm:text-[15px]",
            over ? "bg-red-50 text-red-700" : e.availableCents > 0 ? "bg-good-50 text-good-700" : "text-slate-500",
          )}
        />
        <Meter percent={percent} tone={over ? "over" : "good"} className="col-span-full mt-2" />
      </Link>
    </li>
  );
}

export default async function BudgetPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const ctx = await requireContext();
  const asked = (await searchParams).month;
  const current = startOfMonth(ctx.today);
  const latest = periodStart(current, "month", MONTHS_AHEAD);
  const month =
    isRealDate(asked) && asked >= "2000-01-01" && asked <= endOfMonth(latest) ? startOfMonth(asked) : current;
  const end = endOfMonth(month);

  await syncSchedule(ctx.householdId, ctx.today);
  const [envelopes, { plans: around }, [uncategorised]] = await Promise.all([
    getEnvelopes(ctx.householdId, month, ctx.today),
    // The paydays on either side decide which bills belong to this month's paychecks.
    getPlans(ctx.householdId, addDays(month, -62), addDays(end, 62)),
    db
      .select({ count: sql<number>`count(*)`.mapWith(Number) })
      .from(transactions)
      .where(
        and(
          eq(transactions.householdId, ctx.householdId),
          gte(transactions.date, month),
          lte(transactions.date, end),
          isNull(transactions.categoryId),
          isNull(transactions.transferId),
          isNull(transactions.billOccurrenceId),
          lte(transactions.amountCents, 0),
        ),
      ),
  ]);
  const plans = around.filter((p) => p.date >= month && p.date <= end);
  const income = plans.reduce((n, p) => n + p.amountCents, 0);
  const arrived = plans.filter((p) => p.date <= ctx.today).reduce((n, p) => n + p.amountCents, 0);
  const billsCents = plans.reduce((n, p) => n + p.billsCents, 0);
  const paidCents = plans.reduce((n, p) => n + p.paidCents, 0);
  const assignedCents = plans.reduce((n, p) => n + p.allocatedCents, 0);
  const leftCents = income - billsCents - assignedCents;

  // One line per bill, however many times it comes due.
  const bills = new Map<string, { name: string; planned: number; paid: number }>();
  for (const b of plans.flatMap((p) => p.bills)) {
    const row = bills.get(b.billId) ?? { name: b.name, planned: 0, paid: 0 };
    row.planned += b.amountCents;
    if (b.status === "paid") row.paid += b.amountCents;
    bills.set(b.billId, row);
  }

  const shown = envelopes.filter((e) => !e.archived || e.assignedCents || e.spentCents);
  const groups = [...new Set(shown.map((e) => e.groupName))].map((name) => {
    const items = shown.filter((e) => e.groupName === name);
    const sum = (key: "assignedCents" | "spentCents" | "availableCents") => items.reduce((n, e) => n + e[key], 0);
    return {
      name,
      items,
      totals: [sum("assignedCents"), sum("spentCents"), sum("availableCents")] as [number, number, number],
    };
  });
  const href = (offset: number) => `/budget?month=${periodStart(month, "month", offset)}`;
  const label = monthName(month);
  const toPlan = plans.find((p) => p.leftCents !== 0 && p.date >= ctx.today) ?? plans.find((p) => p.leftCents !== 0);
  const share = (cents: number) => (income > 0 ? Math.max(0, (cents / income) * 100) : 0);

  return (
    <>
      <PageHeader
        wide
        title="Budget"
        action={<PeriodNav label={label} prev={href(-1)} next={month < latest ? href(1) : undefined} />}
      />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="overflow-hidden lg:sticky lg:top-8 lg:order-2">
          <div
            className={clsx(
              "px-4 py-5 text-center sm:px-5",
              leftCents < 0 ? "bg-red-50" : leftCents === 0 ? "bg-good-50" : "bg-brand-50",
            )}
          >
            <p className="text-3xl font-semibold tracking-tight text-slate-900">
              <Money cents={Math.abs(leftCents)} />
            </p>
            <p className="mt-0.5 text-sm font-medium text-slate-600">
              {leftCents < 0
                ? "Over-assigned"
                : leftCents === 0 && income > 0
                  ? "Every dollar has a job"
                  : "Left to assign"}
            </p>
            {toPlan ? (
              <LinkButton href={`/paydays/${toPlan.id}`} size="sm" className="mt-3">
                Plan {formatDate(toPlan.date, { weekday: false })}
              </LinkButton>
            ) : null}
          </div>
          <div className="p-4 sm:p-5">
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
              <span className="bg-slate-900" style={{ width: `${share(billsCents)}%` }} />
              <span className="bg-good-500" style={{ width: `${share(assignedCents)}%` }} />
            </div>
            <dl className="mt-3 space-y-2 text-[15px]">
              {[
                ["Income", income, ""],
                ["Bills", billsCents, "bg-slate-900"],
                ["Categories", assignedCents, "bg-good-500"],
              ].map(([name, cents, dot]) => (
                <div key={name} className="flex items-center gap-2">
                  <dt className="flex items-center gap-2 text-slate-600">
                    {dot ? <span className={clsx("size-2 rounded-full", dot)} aria-hidden /> : null}
                    {name}
                  </dt>
                  <dd className="ml-auto font-semibold text-slate-900">
                    <Money cents={cents as number} />
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </Card>

        <div className="space-y-5">
          <Section
            title="Income"
            columns={["Planned", "Arrived", "To come"]}
            totals={[income, arrived, income - arrived]}
          >
            {plans.map((p) => (
              <li key={p.id}>
                <Link href={`/paydays/${p.id}`} className={clsx(COLUMNS, "min-h-15 py-2.5 hover:bg-slate-50")}>
                  <span className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <IconTile icon="💵" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-slate-900">
                        {formatDate(p.date, { weekday: false })}
                      </span>
                      <span className="block truncate text-sm text-slate-500">{p.name}</span>
                    </span>
                  </span>
                  <Money cents={p.amountCents} className="text-right text-sm text-slate-600 sm:text-[15px]" />
                  <Money
                    cents={p.date <= ctx.today ? p.amountCents : 0}
                    className="hidden text-right text-[15px] text-slate-600 sm:block"
                  />
                  <Money
                    cents={p.date <= ctx.today ? 0 : p.amountCents}
                    className="text-right text-sm font-semibold sm:text-[15px] text-slate-900"
                  />
                </Link>
              </li>
            ))}
            {plans.length ? null : (
              <li className="px-5 py-5 text-sm text-slate-600 sm:text-[15px]">No paydays in {label}.</li>
            )}
          </Section>

          <Section
            title="Bills"
            columns={["Planned", "Paid", "To pay"]}
            totals={[billsCents, paidCents, billsCents - paidCents]}
          >
            {[...bills].map(([id, b]) => (
              <li key={id}>
                <Link href={`/bills/${id}`} className={clsx(COLUMNS, "min-h-15 py-2.5 hover:bg-slate-50")}>
                  <span className="flex min-w-0 items-center gap-2 sm:gap-3">
                    <IconTile icon={iconFor(b.name, null, "🧾")} />
                    <span className="line-clamp-2 leading-snug font-medium text-slate-900">{b.name}</span>
                  </span>
                  <Money cents={b.planned} className="text-right text-sm text-slate-600 sm:text-[15px]" />
                  <Money cents={b.paid} className="hidden text-right text-[15px] text-slate-600 sm:block" />
                  <Money
                    cents={b.planned - b.paid}
                    className={clsx(
                      "text-right text-sm font-semibold sm:text-[15px]",
                      b.planned > b.paid ? "text-slate-900" : "text-slate-500",
                    )}
                  />
                </Link>
              </li>
            ))}
            {bills.size ? null : (
              <li className="px-5 py-5 text-sm text-slate-600 sm:text-[15px]">No bills come out of these paychecks.</li>
            )}
          </Section>

          {groups.map((g) => (
            <Section key={g.name} title={g.name} columns={["Assigned", "Spent", "Available"]} totals={g.totals}>
              {g.items.map((e) => (
                <CategoryRow key={e.id} e={e} href={`/transactions?category=${e.id}&from=${month}&to=${end}`} />
              ))}
            </Section>
          ))}

          <div className="flex flex-wrap items-center gap-x-5 text-sm font-medium text-brand-700">
            <Link href="/settings/categories" className="inline-flex min-h-11 items-center">
              Edit categories ›
            </Link>
            {uncategorised.count ? (
              <Link
                href={`/transactions?category=none&from=${month}&to=${end}`}
                className="inline-flex min-h-11 items-center"
              >
                {uncategorised.count === 1 ? "1 transaction needs" : `${uncategorised.count} transactions need`} a
                category ›
              </Link>
            ) : null}
          </div>
          <p className="text-sm text-slate-500">
            Bills are listed under the month of the paycheck that pays them. Available includes money left from earlier
            months.
          </p>
        </div>
      </div>
    </>
  );
}
