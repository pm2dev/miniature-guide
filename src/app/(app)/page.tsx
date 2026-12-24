import Link from "next/link";
import { redirect } from "next/navigation";
import clsx from "clsx";
import { and, count, eq } from "drizzle-orm";
import { db } from "@/db";
import { bills, incomeSources } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { addDays, formatDate, relativeDays } from "@/lib/dates";
import { currentPlan, getPlanWindow, nextPlan, type PaydayPlan } from "@/lib/plan";
import { monthlyEquivalentCents } from "@/lib/schedule";
import { AccountsSummary } from "@/components/accounts-summary";
import { BillAmount, BillSummary, PaidToggle } from "@/components/bill-row";
import { Card, CardHeader, LinkButton, Money, PageHeader } from "@/components/ui";

function PlanCard({ plan, today, label }: { plan: PaydayPlan; today: string; label: string }) {
  const unpaid = plan.bills.filter((b) => b.status === "due");
  const unpaidCents = unpaid.reduce((s, b) => s + b.amountCents, 0);
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-brand-700 uppercase">{label}</p>
          <p className="mt-0.5 font-semibold text-slate-900">{formatDate(plan.date)}</p>
          <p className="truncate text-sm text-slate-500">
            {plan.name} · {relativeDays(plan.date, today)}
          </p>
        </div>
        <LinkButton href={`/paydays/${plan.id}`} size="sm" variant={plan.leftCents === 0 ? "secondary" : "primary"}>
          {plan.leftCents === 0 ? "View plan" : "Plan it"}
        </LinkButton>
      </div>
      <p className="mt-4 text-sm font-medium text-slate-500">
        {plan.leftCents < 0 ? "Over-assigned by" : plan.leftCents === 0 ? "Every dollar has a job" : "Left to assign"}
      </p>
      <p
        className={clsx(
          "tabular text-3xl font-bold tracking-tight",
          plan.leftCents < 0 ? "text-red-600" : plan.leftCents === 0 ? "text-brand-700" : "text-slate-900",
        )}
      >
        <Money cents={Math.abs(plan.leftCents)} />
      </p>
      <p className="mt-2 text-sm text-slate-600">
        <Money cents={plan.amountCents} /> paycheck · <Money cents={plan.billsCents} /> bills
        {unpaid.length ? (
          <>
            {" "}
            (<Money cents={unpaidCents} /> still to pay)
          </>
        ) : plan.bills.length ? (
          " (all paid)"
        ) : null}
        {plan.allocatedCents ? (
          <>
            {" "}
            · <Money cents={plan.allocatedCents} /> other jobs
          </>
        ) : null}
      </p>
    </Card>
  );
}

export default async function HomePage() {
  const ctx = await requireContext();
  const [[{ sources }], [{ billCount }]] = await Promise.all([
    db.select({ sources: count() }).from(incomeSources).where(eq(incomeSources.householdId, ctx.householdId)),
    db.select({ billCount: count() }).from(bills).where(eq(bills.householdId, ctx.householdId)),
  ]);
  if (sources === 0) redirect("/welcome");

  const [{ plans, unassigned }, activeBills, activeSources] = await Promise.all([
    getPlanWindow(ctx.householdId, ctx.today),
    db.select().from(bills).where(and(eq(bills.householdId, ctx.householdId), eq(bills.active, true))),
    db.select().from(incomeSources).where(and(eq(incomeSources.householdId, ctx.householdId), eq(incomeSources.active, true))),
  ]);
  const current = currentPlan(plans, ctx.today);
  const next = nextPlan(plans, ctx.today);

  // Unpaid bills that are overdue or due in the next two weeks.
  const horizon = addDays(ctx.today, 14);
  const dueSoon = [...unassigned, ...plans.flatMap((p) => p.bills)]
    .filter((b) => b.status === "due" && b.dueDate <= horizon)
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
  const dueSoonCents = dueSoon.reduce((s, b) => s + b.amountCents, 0);

  const monthlyIncome = activeSources.reduce((s, x) => s + monthlyEquivalentCents(x.amountCents, x.frequency), 0);
  const monthlyBills = activeBills.reduce((s, b) => s + monthlyEquivalentCents(b.amountCents, b.frequency), 0);
  const subs = activeBills.filter((b) => b.kind === "subscription");
  const monthlySubs = subs.reduce((s, b) => s + monthlyEquivalentCents(b.amountCents, b.frequency), 0);

  return (
    <>
      <PageHeader title={`Hi, ${ctx.user.name.split(" ")[0]}`} subtitle={formatDate(ctx.today, { year: true })} />

      {billCount === 0 ? (
        <Card className="mb-5 border-l-4 border-brand-500 p-4 sm:p-5">
          <p className="font-semibold text-slate-900">Next, add your bills and subscriptions</p>
          <p className="mt-1 text-[15px] text-slate-600">
            Rent, utilities, streaming, insurance. Payday lines each one up under the paycheck that pays for it.
          </p>
          <LinkButton href="/bills/new" className="mt-3">
            Add my first bill
          </LinkButton>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {current ? <PlanCard plan={current} today={ctx.today} label="This paycheck" /> : null}
        {next ? <PlanCard plan={next} today={ctx.today} label="Next payday" /> : null}
      </div>

      <Card className="mt-5">
        <CardHeader
          title="Due soon"
          subtitle={
            dueSoon.length ? (
              <>
                {dueSoon.length} unpaid in the next two weeks, <Money cents={dueSoonCents} /> total
              </>
            ) : (
              "Nothing unpaid in the next two weeks."
            )
          }
          action={
            <LinkButton href="/bills" variant="secondary" size="sm">
              All bills
            </LinkButton>
          }
        />
        <ul className="mt-2 divide-y divide-slate-100">
          {dueSoon.map((bill) => (
            <li key={bill.id} className="flex min-h-16 items-center gap-1 py-1.5 pr-4 pl-1.5 sm:pr-5 sm:pl-2.5">
              <PaidToggle bill={bill} />
              <BillSummary bill={bill} today={ctx.today} href={`/bills/${bill.billId}`} />
              <BillAmount bill={bill} />
            </li>
          ))}
        </ul>
        <div className={dueSoon.length ? "h-2" : "h-4"} />
      </Card>

      <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
        {[
          { label: "Income per month", cents: monthlyIncome, href: "/settings/income" },
          { label: "Bills per month", cents: monthlyBills, href: "/bills" },
          { label: `${subs.length} ${subs.length === 1 ? "subscription" : "subscriptions"}`, cents: monthlySubs, href: "/bills?kind=subscription", suffix: "/mo" },
        ].map((t) => (
          <Link key={t.label} href={t.href} className="block last:col-span-2 sm:last:col-span-1">
            <Card className="h-full p-4">
              <p className="text-sm font-medium text-slate-500">{t.label}</p>
              <p className="tabular mt-1 text-xl font-bold text-slate-900">
                <Money cents={t.cents} />
                {t.suffix ? <span className="text-sm font-medium text-slate-500">{t.suffix}</span> : null}
              </p>
            </Card>
          </Link>
        ))}
      </div>

      <AccountsSummary householdId={ctx.householdId} />
    </>
  );
}
