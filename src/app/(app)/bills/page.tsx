import Link from "next/link";
import clsx from "clsx";
import { and, asc, eq, gte, inArray, max } from "drizzle-orm";
import { db } from "@/db";
import { billOccurrences, bills } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { addDays, formatDate, relativeDays, type ISODate } from "@/lib/dates";
import { syncSchedule } from "@/lib/plan";
import { FREQUENCY_LABELS, monthlyEquivalentCents, nextOccurrence } from "@/lib/schedule";
import { Badge, Card, EmptyState, LinkButton, Money, PageHeader, Rows } from "@/components/ui";

export const metadata = { title: "Bills" };

type Bill = typeof bills.$inferSelect;
type Item = Bill & { next: ISODate | null; nextCents: number };

const FILTERS = [
  { kind: null, label: "All", href: "/bills" },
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

export default async function BillsPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string | string[] }>;
}) {
  const ctx = await requireContext();
  const param = (await searchParams).kind;
  const kind = param === "bill" || param === "subscription" ? param : null;

  await syncSchedule(ctx.householdId, ctx.today);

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
      <PageHeader
        title="Bills"
        subtitle="Your bills and subscriptions."
        action={<LinkButton href={addHref}>Add</LinkButton>}
      />

      <nav aria-label="Filter" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.label}
            href={f.href}
            aria-current={f.kind === kind ? "page" : undefined}
            className={clsx(
              "inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold",
              f.kind === kind
                ? "bg-brand-600 text-white"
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
