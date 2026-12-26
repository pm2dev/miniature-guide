import Link from "next/link";
import clsx from "clsx";
import { and, asc, eq, gte, inArray, lte, max } from "drizzle-orm";
import { db } from "@/db";
import { billOccurrences, bills, paydays } from "@/db/schema";
import { isRealDate } from "@/lib/csv";
import { requireContext, type AppContext } from "@/lib/auth";
import { monthName, periodStart } from "@/lib/cash-flow";
import { iconFor } from "@/lib/category-icon";
import { addDays, endOfMonth, formatDate, relativeDays, startOfMonth, type ISODate } from "@/lib/dates";
import { syncSchedule } from "@/lib/plan";
import { FREQUENCY_LABELS, monthlyEquivalentCents, nextOccurrence } from "@/lib/schedule";
import { BillAmount, BillSummary, PaidToggle } from "@/components/bill-row";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  IconTile,
  LinkButton,
  Meter,
  Money,
  PageHeader,
  PeriodNav,
  Rows,
  Segmented,
} from "@/components/ui";
import { BillCalendar } from "./calendar";

export const metadata = { title: "Recurring" };

/** Due dates are laid out this many months ahead (see FUTURE_DAYS in src/lib/plan.ts). */
const MONTHS_AHEAD = 3;

type Bill = typeof bills.$inferSelect;
type Item = Bill & { next: ISODate | null; nextCents: number };

const FILTERS = [
  { kind: null, label: "All", href: "/bills?view=all" },
  { kind: "bill", label: "Bills", href: "/bills?kind=bill" },
  { kind: "subscription", label: "Subscriptions", href: "/bills?kind=subscription" },
] as const;

function BillRow({ item, today }: { item: Item; today: ISODate }) {
  const overdue = item.active && item.next !== null && item.next < today;
  return (
    <li>
      <Link
        href={`/bills/${item.id}`}
        className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5"
      >
        <IconTile icon={iconFor(item.name, null, "🧾")} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-slate-900">{item.name}</span>
          <span className="mt-0.5 block text-sm text-slate-500">
            {FREQUENCY_LABELS[item.frequency]}
            {item.active ? (
              <>
                {" · "}
                <span className={clsx(overdue && "font-medium text-red-600")}>
                  {item.next
                    ? `${overdue ? "Overdue since" : "Due"} ${formatDate(item.next)} (${relativeDays(item.next, today)})`
                    : "No upcoming dates"}
                </span>
              </>
            ) : null}
          </span>
          {item.autopay || item.kind === "subscription" ? (
            <span className="mt-1 flex flex-wrap gap-1.5">
              {item.autopay ? <Badge tone="blue">Autopay</Badge> : null}
              {item.kind === "subscription" ? <Badge>Subscription</Badge> : null}
            </span>
          ) : null}
        </span>
        <Money cents={item.nextCents} className="shrink-0 font-semibold text-slate-900" />
        <span className="text-slate-400" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}

/** Every bill and subscription, whatever month it is next due. */
async function AllBills({ ctx, kind }: { ctx: AppContext; kind: "bill" | "subscription" | null }) {
  const rows = await db
    .select()
    .from(bills)
    .where(and(eq(bills.householdId, ctx.householdId), kind ? eq(bills.kind, kind) : undefined))
    .orderBy(asc(bills.name));
  const ids = rows.map((b) => b.id);

  const [dueRows, settledRows] = ids.length
    ? await Promise.all([
        db
          .select({
            billId: billOccurrences.billId,
            dueDate: billOccurrences.dueDate,
            amountCents: billOccurrences.amountCents,
          })
          .from(billOccurrences)
          .where(
            and(
              eq(billOccurrences.householdId, ctx.householdId),
              inArray(billOccurrences.billId, ids),
              eq(billOccurrences.status, "due"),
              gte(billOccurrences.dueDate, addDays(ctx.today, -30)),
            ),
          )
          .orderBy(asc(billOccurrences.dueDate)),
        // Latest date already paid or skipped, so the fallback below looks past it.
        db
          .select({ billId: billOccurrences.billId, last: max(billOccurrences.dueDate) })
          .from(billOccurrences)
          .where(
            and(
              eq(billOccurrences.householdId, ctx.householdId),
              inArray(billOccurrences.billId, ids),
              inArray(billOccurrences.status, ["paid", "skipped"]),
            ),
          )
          .groupBy(billOccurrences.billId),
      ])
    : [[], []];

  const firstDue = new Map<string, (typeof dueRows)[number]>();
  for (const row of dueRows) if (!firstDue.has(row.billId)) firstDue.set(row.billId, row);
  const lastSettled = new Map(settledRows.map((r) => [r.billId, r.last]));

  const items: Item[] = rows.map((bill) => {
    const due = firstDue.get(bill.id);
    if (due) return { ...bill, next: due.dueDate, nextCents: due.amountCents };
    const settled = lastSettled.get(bill.id);
    let from = ctx.today;
    if (settled && settled >= from) from = addDays(settled, 1);
    if (bill.anchorDate > from) from = bill.anchorDate;
    return { ...bill, next: nextOccurrence(bill, from), nextCents: bill.amountCents };
  });

  const byNext = (a: Item, b: Item) => (a.next ?? "9999").localeCompare(b.next ?? "9999");
  const active = items.filter((i) => i.active).sort(byNext);
  const paused = items.filter((i) => !i.active);
  const perMonth = active
    .filter((i) => !i.endDate || i.endDate >= ctx.today)
    .reduce((sum, i) => sum + monthlyEquivalentCents(i.amountCents, i.frequency), 0);

  const addHref = kind === "subscription" ? "/bills/new?kind=subscription" : "/bills/new";
  const noun = kind === "subscription" ? "subscriptions" : kind === "bill" ? "bills" : "bills or subscriptions";

  return (
    <>
      <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.label}
            href={f.href}
            aria-current={f.kind === kind ? "page" : undefined}
            className={clsx(
              "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold",
              f.kind === kind
                ? "bg-slate-900 text-white"
                : "bg-white text-slate-700 ring-1 ring-inset ring-slate-300 hover:bg-slate-50",
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <EmptyState title={`No ${noun} yet`} action={<LinkButton href={addHref}>Add your first one</LinkButton>}>
          Add what you pay regularly, and each payday will show what is due and what is left.
        </EmptyState>
      ) : (
        <>
          <Card className="mb-4">
            <dl className="grid grid-cols-2 divide-x divide-slate-100 text-center">
              {[
                ["Per month", perMonth],
                ["Per year", perMonth * 12],
              ].map(([label, cents]) => (
                <div key={label} className="px-2 py-3">
                  <dt className="text-xs font-medium text-slate-500">{label}</dt>
                  <dd className="mt-0.5 text-xl font-bold text-slate-900">
                    <Money cents={cents as number} />
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          {active.length ? (
            <Card className="overflow-hidden">
              <Rows>
                {active.map((item) => (
                  <BillRow key={item.id} item={item} today={ctx.today} />
                ))}
              </Rows>
            </Card>
          ) : null}

          {paused.length ? (
            <section className="mt-6">
              <h2 className="mb-2 text-base font-semibold text-slate-900">Paused</h2>
              <Card className="overflow-hidden">
                <Rows>
                  {paused.map((item) => (
                    <BillRow key={item.id} item={item} today={ctx.today} />
                  ))}
                </Rows>
              </Card>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

/** One month: a calendar of due dates and paydays, and what is paid and still to pay. */
async function BillMonth({ ctx, month }: { ctx: AppContext; month: ISODate }) {
  const end = endOfMonth(month);
  const [occurrences, paydayRows] = await Promise.all([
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
          eq(billOccurrences.householdId, ctx.householdId),
          gte(billOccurrences.dueDate, month),
          lte(billOccurrences.dueDate, end),
          inArray(billOccurrences.status, ["due", "paid"]),
        ),
      )
      .orderBy(asc(billOccurrences.dueDate), asc(bills.name)),
    db
      .select({ id: paydays.id, date: paydays.date, name: paydays.name, amountCents: paydays.amountCents })
      .from(paydays)
      .where(and(eq(paydays.householdId, ctx.householdId), gte(paydays.date, month), lte(paydays.date, end)))
      .orderBy(asc(paydays.date)),
  ]);
  const due = occurrences.filter((o) => o.status === "due");
  const paid = occurrences.filter((o) => o.status === "paid");
  const sum = (items: typeof occurrences) => items.reduce((n, o) => n + o.amountCents, 0);
  const total = sum(occurrences);
  const latest = periodStart(ctx.today, "month", MONTHS_AHEAD);
  const href = (offset: number) => `/bills?month=${periodStart(month, "month", offset)}`;

  const list = (title: string, items: typeof occurrences) =>
    items.length ? (
      <Card className="overflow-hidden">
        <CardHeader title={title} action={<Money cents={sum(items)} className="font-semibold text-slate-900" />} />
        <ul className="mt-2 divide-y divide-slate-100">
          {items.map((bill) => (
            <li key={bill.id} className="flex min-h-16 items-center gap-1 py-1.5 pr-4 pl-1.5 sm:pr-5 sm:pl-2.5">
              <PaidToggle bill={bill} />
              <BillSummary bill={bill} today={ctx.today} href={`/bills/${bill.billId}`} />
              <BillAmount bill={bill} />
            </li>
          ))}
        </ul>
      </Card>
    ) : null;

  return (
    <>
      <div className="mb-4">
        <PeriodNav label={monthName(month)} prev={href(-1)} next={month < latest ? href(1) : undefined} />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <BillCalendar month={month} today={ctx.today} bills={occurrences} paydays={paydayRows} />
        <div className="space-y-5">
          <Card className="p-4 sm:p-5">
            <p className="text-sm font-medium text-slate-500">Left to pay</p>
            <p className="text-3xl font-semibold tracking-tight text-slate-900">
              <Money cents={total - sum(paid)} />
            </p>
            <Meter percent={total ? (sum(paid) / total) * 100 : 0} className="mt-3 h-2" />
            <p className="mt-2 text-sm text-slate-600">
              <Money cents={sum(paid)} /> paid of <Money cents={total} />
            </p>
          </Card>
          {list(month > ctx.today ? "Coming up" : "To pay", due)}
          {list("Paid", paid)}
          {occurrences.length ? null : (
            <Card className="p-5 text-[15px] text-slate-600">Nothing is due in {monthName(month)}.</Card>
          )}
        </div>
      </div>
    </>
  );
}

export default async function BillsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireContext();
  const params = await searchParams;
  const kind = params.kind === "bill" || params.kind === "subscription" ? params.kind : null;
  const all = kind !== null || params.view === "all";
  const latest = endOfMonth(periodStart(ctx.today, "month", MONTHS_AHEAD));
  const asked = params.month;
  const month = startOfMonth(isRealDate(asked) && asked >= "2000-01-01" && asked <= latest ? asked : ctx.today);
  await syncSchedule(ctx.householdId, ctx.today);

  return (
    <>
      <PageHeader
        wide={!all}
        title="Recurring"
        subtitle="Your bills and subscriptions."
        action={
          <LinkButton href={kind === "subscription" ? "/bills/new?kind=subscription" : "/bills/new"}>Add</LinkButton>
        }
      />
      <Segmented
        label="View"
        className="mb-4"
        items={[
          { label: "By month", href: "/bills", active: !all },
          { label: "All bills", href: "/bills?view=all", active: all },
        ]}
      />
      {all ? <AllBills ctx={ctx} kind={kind} /> : <BillMonth ctx={ctx} month={month} />}
    </>
  );
}
