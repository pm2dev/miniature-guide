import { notFound } from "next/navigation";
import Link from "next/link";
import clsx from "clsx";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, paydays } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { addDays, formatDate, relativeDays } from "@/lib/dates";
import { centsToInput } from "@/lib/money";
import { getPlans, syncSchedule } from "@/lib/plan";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/client";
import { BillAmount, BillSummary, PaidToggle } from "@/components/bill-row";
import { Button, Card, CardHeader, LinkButton, Money, MoneyInput, PageHeader, Select } from "@/components/ui";
import {
  deletePayday,
  moveOccurrence,
  saveAllocations,
  setOccurrenceStatus,
  updateOccurrenceAmount,
  updatePaydayAmount,
} from "../actions";
import { PlanForm } from "./plan-form";

export const metadata = { title: "Payday plan" };

export default async function PaydayPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [payday] = await db
    .select()
    .from(paydays)
    .where(and(eq(paydays.id, id), eq(paydays.householdId, ctx.householdId)));
  if (!payday) notFound();

  await syncSchedule(ctx.householdId, ctx.today);
  // Load neighbours too, so bills can be moved to the payday before or after.
  const [{ plans }, cats] = await Promise.all([
    getPlans(ctx.householdId, addDays(payday.date, -62), addDays(payday.date, 93)),
    db
      .select()
      .from(categories)
      .where(eq(categories.householdId, ctx.householdId))
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
  ]);
  const index = plans.findIndex((p) => p.id === id);
  const plan = plans[index];
  if (!plan) notFound();
  const neighbours = plans.slice(Math.max(0, index - 2), index + 4).filter((p) => p.id !== id);
  const prev = plans[index - 1];
  const next = plans[index + 1];

  const available = plan.amountCents - plan.billsCents;
  const unpaid = plan.bills.filter((b) => b.status === "due");
  const pct = (n: number) => (plan.amountCents > 0 ? Math.min(100, Math.max(0, (n / plan.amountCents) * 100)) : 0);

  return (
    <>
      <PageHeader
        back={{ href: "/paydays", label: "Paydays" }}
        title={formatDate(plan.date, { year: plan.date.slice(0, 4) !== ctx.today.slice(0, 4) })}
        subtitle={
          <>
            {plan.name} · {relativeDays(plan.date, ctx.today)}
            {plan.periodEnd ? ` · covers bills due through ${formatDate(plan.periodEnd, { weekday: false })}` : ""}
          </>
        }
      />

      <Card className="mb-5 overflow-hidden">
        <div className="px-4 pt-4 sm:px-5">
          <p className="text-sm font-medium text-slate-500">
            {plan.leftCents < 0 ? "Over-assigned by" : plan.leftCents === 0 ? "Every dollar has a job" : "Left to assign"}
          </p>
          <p
            className={clsx(
              "tabular text-4xl font-bold tracking-tight",
              plan.leftCents < 0 ? "text-red-600" : plan.leftCents === 0 ? "text-brand-700" : "text-slate-900",
            )}
          >
            <Money cents={Math.abs(plan.leftCents)} />
          </p>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
            <div className="bg-slate-800" style={{ width: `${pct(plan.billsCents)}%` }} />
            <div className="bg-brand-500" style={{ width: `${pct(plan.allocatedCents)}%` }} />
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-3 divide-x divide-slate-100 border-t border-slate-100 text-center">
          {[
            ["Paycheck", plan.amountCents, ""],
            ["Bills", plan.billsCents, "bg-slate-800"],
            ["Other jobs", plan.allocatedCents, "bg-brand-500"],
          ].map(([label, cents, dot]) => (
            <div key={label as string} className="px-2 py-3">
              <dt className="flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500">
                {dot ? <span className={clsx("size-2 rounded-full", dot as string)} /> : null}
                {label}
              </dt>
              <dd className="tabular mt-0.5 text-[15px] font-semibold text-slate-900">
                <Money cents={cents as number} />
              </dd>
            </div>
          ))}
        </dl>
        <details className="border-t border-slate-100">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium text-brand-700 sm:px-5">
            Paid a different amount this time?
          </summary>
          <div className="px-4 pb-4 sm:px-5">
            <ActionForm action={updatePaydayAmount.bind(null, plan.id)} className="flex items-start gap-2">
              <MoneyInput name="amount" defaultValue={centsToInput(plan.amountCents)} aria-label="Paycheck amount" className="flex-1" />
              <SubmitButton variant="secondary">Update</SubmitButton>
            </ActionForm>
            {!payday.incomeSourceId ? (
              <form action={deletePayday.bind(null, plan.id)} className="mt-3">
                <ConfirmSubmit size="sm" confirmText="Tap again to delete this payday">
                  Delete this one-off payday
                </ConfirmSubmit>
              </form>
            ) : null}
          </div>
        </details>
      </Card>

      <Card className="mb-5">
        <CardHeader
          title="Bills from this paycheck"
          subtitle={
            plan.bills.length
              ? `${plan.bills.length - unpaid.length} of ${plan.bills.length} paid`
              : "Nothing is due before your next payday."
          }
          action={
            <LinkButton href="/bills/new" variant="secondary" size="sm">
              Add bill
            </LinkButton>
          }
        />
        <ul className="mt-2 divide-y divide-slate-100">
          {plan.bills.map((bill) => (
            <li key={bill.id}>
              <details className="group">
                <summary className="flex min-h-16 cursor-pointer list-none items-center gap-1 py-1.5 pr-4 pl-1.5 sm:pr-5 sm:pl-2.5 [&::-webkit-details-marker]:hidden">
                  <PaidToggle bill={bill} />
                  <BillSummary bill={bill} today={ctx.today} />
                  <BillAmount bill={bill} />
                  <span className="ml-1 text-slate-400 transition-transform group-open:rotate-90" aria-hidden>
                    ›
                  </span>
                </summary>
                <div className="space-y-3 bg-slate-50 px-4 py-3 sm:px-5">
                  <ActionForm action={updateOccurrenceAmount.bind(null, bill.id)} className="flex items-end gap-2">
                    <label className="flex-1">
                      <span className="mb-1 block text-sm font-medium text-slate-700">Amount this time</span>
                      <MoneyInput name="amount" defaultValue={centsToInput(bill.amountCents)} />
                    </label>
                    <SubmitButton variant="secondary">Update</SubmitButton>
                  </ActionForm>
                  {neighbours.length ? (
                    <form action={moveOccurrence.bind(null, bill.id)} className="flex items-end gap-2">
                      <label className="min-w-0 flex-1">
                        <span className="mb-1 block text-sm font-medium text-slate-700">Pay from a different payday</span>
                        <Select name="paydayId" defaultValue="">
                          <option value="" disabled>
                            Choose a payday
                          </option>
                          {neighbours.map((p) => (
                            <option key={p.id} value={p.id}>
                              {formatDate(p.date)} · {p.name}
                            </option>
                          ))}
                          {bill.paydayId ? <option value="auto">Back to its usual payday</option> : null}
                        </Select>
                      </label>
                      <Button variant="secondary">Move</Button>
                    </form>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <form action={setOccurrenceStatus.bind(null, bill.id, "skipped")}>
                      <Button variant="ghost" size="sm">
                        Skip this time
                      </Button>
                    </form>
                    <LinkButton href={`/bills/${bill.billId}`} variant="ghost" size="sm">
                      Edit bill
                    </LinkButton>
                  </div>
                </div>
              </details>
            </li>
          ))}
        </ul>
        {plan.bills.length ? <div className="h-2" /> : <div className="h-4" />}
      </Card>

      <Card className="mb-5">
        <CardHeader
          title="Everything else"
          subtitle={
            <>
              <Money cents={available} /> is left after bills. Give it a job.
            </>
          }
          action={
            <LinkButton href="/settings/categories" variant="secondary" size="sm">
              Edit list
            </LinkButton>
          }
        />
        <div className="mt-2">
          <PlanForm
            key={plan.allocations.map((a) => `${a.categoryId}:${a.amountCents}`).join(",") + available}
            action={saveAllocations.bind(null, plan.id)}
            availableCents={available}
            categories={cats
              // Archived jobs stay visible only while this payday still has money in them.
              .filter((c) => !c.archived || plan.allocations.some((a) => a.categoryId === c.id))
              .map((c) => ({
              id: c.id,
              name: c.name,
              groupName: c.groupName,
              defaultCents: c.defaultPerPaydayCents,
              currentCents: plan.allocations.find((a) => a.categoryId === c.id)?.amountCents ?? 0,
            }))}
          />
        </div>
      </Card>

      <nav className="flex justify-between gap-3 text-sm font-medium">
        {prev ? (
          <Link href={`/paydays/${prev.id}`} className="inline-flex min-h-11 items-center text-brand-700">
            ‹ {formatDate(prev.date, { weekday: false })}
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`/paydays/${next.id}`} className="inline-flex min-h-11 items-center text-brand-700">
            {formatDate(next.date, { weekday: false })} ›
          </Link>
        ) : null}
      </nav>
    </>
  );
}
