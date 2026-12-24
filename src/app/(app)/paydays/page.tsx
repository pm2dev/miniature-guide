import Link from "next/link";
import clsx from "clsx";
import { requireContext } from "@/lib/auth";
import { formatDate, relativeDays } from "@/lib/dates";
import { currentPlan, getPlanWindow, type PaydayPlan } from "@/lib/plan";
import { ActionForm, SubmitButton } from "@/components/client";
import { Badge, Card, EmptyState, Field, Input, LinkButton, Money, MoneyInput, PageHeader } from "@/components/ui";
import { addPayday } from "./actions";

export const metadata = { title: "Paydays" };

function PaydayCard({ plan, today, current }: { plan: PaydayPlan; today: string; current: boolean }) {
  const unpaid = plan.bills.filter((b) => b.status === "due").length;
  return (
    <li>
      <Link href={`/paydays/${plan.id}`} className="block">
        <Card className={clsx("p-4 transition-shadow hover:shadow-md sm:p-5", current && "ring-2 ring-brand-500")}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
                {formatDate(plan.date)}
                {current ? <Badge tone="green">Current</Badge> : null}
              </p>
              <p className="mt-0.5 truncate text-sm text-slate-500">
                {plan.name} · {relativeDays(plan.date, today)}
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-xs font-medium text-slate-500">{plan.leftCents < 0 ? "Over by" : "Left to assign"}</p>
              <p
                className={clsx(
                  "tabular text-lg font-bold",
                  plan.leftCents < 0 ? "text-red-600" : plan.leftCents === 0 ? "text-brand-700" : "text-slate-900",
                )}
              >
                <Money cents={Math.abs(plan.leftCents)} />
              </p>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-600">
            <Money cents={plan.amountCents} /> paycheck · <Money cents={plan.billsCents} /> in {plan.bills.length}{" "}
            {plan.bills.length === 1 ? "bill" : "bills"}
            {plan.bills.length ? (unpaid ? ` (${unpaid} unpaid)` : " (all paid)") : ""}
            {plan.allocatedCents ? (
              <>
                {" "}
                · <Money cents={plan.allocatedCents} /> other jobs
              </>
            ) : null}
          </p>
        </Card>
      </Link>
    </li>
  );
}

export default async function PaydaysPage() {
  const ctx = await requireContext();
  const { plans } = await getPlanWindow(ctx.householdId, ctx.today);
  const current = currentPlan(plans, ctx.today);
  const upcoming = plans.filter((p) => p.date >= (current?.date ?? ctx.today)).slice(0, 8);
  const earlier = plans.filter((p) => current && p.date < current.date).reverse();

  return (
    <>
      <PageHeader title="Paydays" subtitle="Plan each paycheck before it lands." />
      {plans.length === 0 ? (
        <EmptyState
          title="No paydays yet"
          action={<LinkButton href="/welcome">Set up my paycheck</LinkButton>}
        >
          Tell Payday when you get paid and it will lay out every payday with the bills due before the next one.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {upcoming.map((p) => (
            <PaydayCard key={p.id} plan={p} today={ctx.today} current={p.id === current?.id} />
          ))}
        </ul>
      )}

      <details className="mt-6">
        <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-brand-700">
          Add a one-off payday (bonus, refund, side job)
        </summary>
        <Card className="mt-2 p-4 sm:p-5">
          <ActionForm action={addPayday} className="grid gap-4 sm:grid-cols-3">
            <Field label="Name">
              <Input name="name" placeholder="Bonus" maxLength={80} required />
            </Field>
            <Field label="Date">
              <Input name="date" type="date" defaultValue={ctx.today} required />
            </Field>
            <Field label="Amount">
              <MoneyInput name="amount" required />
            </Field>
            <div className="sm:col-span-3">
              <SubmitButton pendingText="Adding…">Add payday</SubmitButton>
            </div>
          </ActionForm>
        </Card>
      </details>

      {earlier.length ? (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-brand-700">
            Earlier paydays ({earlier.length})
          </summary>
          <ul className="mt-2 space-y-3">
            {earlier.map((p) => (
              <PaydayCard key={p.id} plan={p} today={ctx.today} current={false} />
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
