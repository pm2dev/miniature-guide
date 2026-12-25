import Link from "next/link";
import clsx from "clsx";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { households } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { getDebtHistory, getDebts } from "@/lib/accounts";
import { monthLabel, monthsText, percentPaid, planPayoff } from "@/lib/debt";
import { centsToInput } from "@/lib/money";
import { ActionForm, SubmitButton } from "@/components/client";
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  Field,
  LinkButton,
  Money,
  MoneyInput,
  PageHeader,
  Row,
  Rows,
} from "@/components/ui";
import { ProgressBar } from "../accounts/progress-bar";
import { saveDebtPlan } from "./actions";

export const metadata = { title: "Debt payoff" };

const STRATEGIES = [
  { value: "snowball", title: "Smallest balance first", text: "Clears a whole debt soonest." },
  { value: "avalanche", title: "Highest interest first", text: "Costs the least overall." },
] as const;

export default async function DebtPage() {
  const ctx = await requireContext();
  const [debts, [settings]] = await Promise.all([
    getDebts(ctx.householdId, ctx.today),
    db
      .select({ strategy: households.debtStrategy, extraCents: households.debtExtraCents })
      .from(households)
      .where(eq(households.id, ctx.householdId)),
  ]);

  if (debts.length === 0) {
    return (
      <>
        <PageHeader title="Debt payoff" />
        <EmptyState title="No debts added" action={<LinkButton href="/accounts/new?type=credit">Add a debt</LinkButton>}>
          Add each credit card and loan with what you owe, the interest rate and the monthly payment. You will see when
          each one will be gone and how much faster extra payments get you there.
        </EmptyState>
      </>
    );
  }

  const { strategy, extraCents } = settings;
  const history = await getDebtHistory(ctx.householdId, debts, ctx.today);
  const input = debts.map((d) => ({
    id: d.id,
    owedCents: d.owedCents,
    aprBps: d.aprBps,
    monthlyPaymentCents: d.paymentCents,
  }));
  const plan = planPayoff(input, { strategy, extraCents });
  const other = planPayoff(input, { strategy: strategy === "snowball" ? "avalanche" : "snowball", extraCents });
  const regular = planPayoff(input, { strategy, extraCents: 0, rollOver: false });

  const owed = debts.reduce((n, d) => n + Math.max(0, d.owedCents), 0);
  const start = debts.reduce((n, d) => n + Math.max(0, d.startCents), 0);
  const paid = start - owed;
  const missing = debts.filter((d) => d.owedCents > 0 && (d.aprBps === null || !d.paymentCents));
  const sorted = [
    ...plan.order.map((id) => debts.find((d) => d.id === id)!),
    ...debts.filter((d) => d.owedCents <= 0),
  ];
  const fasterBy = plan.months !== null && regular.months !== null ? regular.months - plan.months : 0;
  const saves = regular.interestCents - plan.interestCents;
  const otherSaves =
    plan.months !== null && other.months !== null && strategy === "snowball"
      ? plan.interestCents - other.interestCents
      : 0;

  return (
    <>
      <PageHeader title="Debt payoff" action={<LinkButton href="/accounts/new?type=credit">Add a debt</LinkButton>} />

      <Card className="mb-5 p-4 sm:p-5">
        <p className="text-sm font-medium text-slate-500">{owed ? "You owe" : "You are debt-free"}</p>
        <p className={clsx("text-4xl font-bold tracking-tight", owed ? "text-slate-900" : "text-brand-700")}>
          <Money cents={owed} />
        </p>
        {start > 0 ? (
          <>
            <ProgressBar percent={percentPaid(owed, start)} className="mt-3" />
            <p className="mt-1.5 text-sm text-slate-600">
              {paid >= 0 ? (
                <>
                  <Money cents={paid} /> paid of <Money cents={start} />
                </>
              ) : (
                <>
                  <Money cents={0 - paid} /> more than the <Money cents={start} /> you started with
                </>
              )}
            </p>
          </>
        ) : null}
        {owed ? (
          <div className="mt-4 border-t border-slate-100 pt-4 text-[15px] text-slate-700">
            {plan.months === null ? (
              <p className="font-medium text-red-700">
                These payments do not clear your debts. Add the missing payments, or pay extra each month.
              </p>
            ) : (
              <>
                <p>
                  Debt-free by <strong className="text-slate-900">{monthLabel(ctx.today, plan.months)}</strong>, in{" "}
                  {monthsText(plan.months)}, with about <Money cents={plan.interestCents} /> in interest.
                </p>
                {regular.months === null ? (
                  <p className="mt-1 text-brand-800">Regular payments alone would never clear them.</p>
                ) : fasterBy > 0 || saves > 0 ? (
                  <p className="mt-1 text-brand-800">
                    That is {fasterBy > 0 ? `${monthsText(fasterBy)} sooner` : "the same date"}
                    {saves > 0 ? (
                      <>
                        {" "}
                        and saves <Money cents={saves} /> in interest
                      </>
                    ) : null}{" "}
                    compared with regular payments only.
                  </p>
                ) : null}
              </>
            )}
          </div>
        ) : null}
      </Card>

      {missing.length ? (
        <Card className="mb-5 border-l-4 border-amber-400 p-4 sm:p-5">
          <p className="font-semibold text-slate-900">Finish these for accurate dates</p>
          <ul className="mt-1">
            {missing.map((d) => (
              <li key={d.id}>
                <Link href={`/accounts/${d.id}/edit`} className="inline-flex min-h-11 items-center text-[15px] font-medium text-brand-700">
                  {d.name}: add the{" "}
                  {[d.aprBps === null ? "interest rate" : "", d.paymentCents ? "" : "monthly payment"]
                    .filter(Boolean)
                    .join(" and ")}{" "}
                  ›
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {owed ? (
        <Card className="mb-5 p-4 sm:p-5">
          <h2 className="mb-3 text-base font-semibold text-slate-900">Your plan</h2>
          <ActionForm action={saveDebtPlan} className="space-y-4">
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-slate-700">Which debt gets extra money first?</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {STRATEGIES.map((s) => (
                  <label
                    key={s.value}
                    className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 ring-1 ring-slate-300 ring-inset has-checked:bg-brand-50 has-checked:ring-2 has-checked:ring-brand-600"
                  >
                    <input
                      type="radio"
                      name="strategy"
                      value={s.value}
                      defaultChecked={strategy === s.value}
                      className="size-5 accent-brand-600"
                    />
                    <span>
                      <span className="block text-[15px] font-semibold text-slate-900">{s.title}</span>
                      <span className="block text-sm text-slate-600">{s.text}</span>
                    </span>
                  </label>
                ))}
              </div>
              {otherSaves > 0 ? (
                <p className="mt-2 text-sm text-slate-600">
                  Highest interest first would save about <Money cents={otherSaves} /> more in interest.
                </p>
              ) : null}
            </fieldset>
            <Field
              label="Extra each month"
              hint="On top of the regular payments. When one debt is gone, its payment moves to the next one."
            >
              <MoneyInput name="extra" defaultValue={extraCents ? centsToInput(extraCents) : undefined} />
            </Field>
            <SubmitButton className="w-full sm:w-auto" pendingText="Working it out…">
              Update plan
            </SubmitButton>
          </ActionForm>
        </Card>
      ) : null}

      <Card className="mb-5 overflow-hidden">
        <CardHeader title="Your debts" subtitle={plan.order.length > 1 ? "In the order your plan pays them." : undefined} />
        <Rows className="mt-2">
          {sorted.map((d, i) => {
            const month = plan.paidOffIn.get(d.id);
            const done = d.owedCents <= 0;
            return (
              <li key={d.id}>
                <Link href={`/accounts/${d.id}`} className="block px-4 py-3 hover:bg-slate-50 sm:px-5">
                  <span className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-slate-900">{d.name}</span>
                      <span className="block text-sm text-slate-500">
                        {d.aprBps === null ? "Rate not entered" : `${centsToInput(d.aprBps)}% APR`}
                        {d.paymentCents ? (
                          <>
                            {" · "}
                            <Money cents={d.paymentCents} /> a month
                          </>
                        ) : null}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <Money cents={Math.max(0, d.owedCents)} className="font-bold text-slate-900" />
                      <span className="block text-sm text-slate-500">
                        {done ? "" : month ? `Gone ${monthLabel(ctx.today, month)}` : "No end date"}
                      </span>
                    </span>
                  </span>
                  <ProgressBar percent={percentPaid(d.owedCents, d.startCents)} className="mt-2" />
                  {done ? (
                    <span className="mt-2 block">
                      <Badge tone="green">Paid off</Badge>
                    </span>
                  ) : i === 0 && extraCents > 0 ? (
                    <span className="mt-2 block">
                      <Badge tone="blue">Extra money goes here</Badge>
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </Rows>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title="Month by month"
          subtitle={
            history.length > 1
              ? "What you owed at the end of each month."
              : "Next month you will see here how much your debt went down."
          }
        />
        <Rows className="mt-2">
          {history
            .map((h, i) => ({ ...h, change: i ? h.owedCents - history[i - 1].owedCents : null }))
            .reverse()
            .map((h, i) => (
              <Row key={h.month}>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-slate-900">
                    {monthLabel(h.month, 0)}
                    {i === 0 ? " so far" : ""}
                  </span>
                  {h.change ? (
                    <span className={clsx("block text-sm", h.change < 0 ? "text-brand-700" : "text-red-600")}>
                      {h.change < 0 ? "Down" : "Up"} <Money cents={Math.abs(h.change)} />
                    </span>
                  ) : null}
                </span>
                <Money cents={h.owedCents} className="font-semibold text-slate-900" />
              </Row>
            ))}
        </Rows>
      </Card>
    </>
  );
}
