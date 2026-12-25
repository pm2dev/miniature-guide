import type { ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import type { AppContext } from "@/lib/auth";
import { getAccounts, getDebts } from "@/lib/accounts";
import { cumulativeSpending, periodStart } from "@/lib/cash-flow";
import { getFlowTransactions } from "@/lib/cash-flow-data";
import type { WidgetId } from "@/lib/dashboard";
import { addDays, daysInMonth, endOfMonth, formatDate, relativeDays } from "@/lib/dates";
import { percentPaid } from "@/lib/debt";
import { getEnvelopes } from "@/lib/envelopes";
import { getGoals } from "@/lib/goals";
import type { Range } from "@/lib/net-worth";
import { currentPlan, nextPlan, type PaydayPlan, type PlanBill } from "@/lib/plan";
import { BillAmount, BillSummary, PaidToggle } from "@/components/bill-row";
import { LineChart } from "@/components/charts";
import { GoalSummary } from "@/components/goal-summary";
import { NetWorthCard } from "@/components/net-worth-card";
import { TransactionRow } from "@/components/transaction-row";
import { Card, IconTile, LinkButton, Meter, Money } from "@/components/ui";
import { listTransactions } from "./transactions/rows";

export interface WidgetData {
  ctx: AppContext;
  plans: PaydayPlan[];
  unassigned: PlanBill[];
  range: Range;
}

/** Card with a title that opens the full page. */
function Widget({
  title,
  href,
  value,
  note,
  children,
}: {
  title: string;
  href: string;
  value?: ReactNode;
  note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card className="overflow-hidden">
      <Link href={href} className="group flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5">
        <span>
          <span className="block text-sm font-medium text-slate-500 group-hover:text-slate-900">{title}</span>
          {value ? <span className="block text-2xl font-semibold tracking-tight text-slate-900">{value}</span> : null}
          {note ? <span className="mt-0.5 block text-sm text-slate-500">{note}</span> : null}
        </span>
        <span className="text-xl leading-5 text-slate-400 group-hover:text-slate-900" aria-hidden>
          ›
        </span>
      </Link>
      {children}
    </Card>
  );
}

function Empty({ children, href, action }: { children: ReactNode; href: string; action: string }) {
  return (
    <div className="border-t border-slate-100 px-4 py-5 sm:px-5">
      <p className="mb-3 text-[15px] text-slate-600">{children}</p>
      <LinkButton href={href} variant="secondary" size="sm">
        {action}
      </LinkButton>
    </div>
  );
}

function PlanPanel({ plan, today, label }: { plan: PaydayPlan; today: string; label: string }) {
  const share = (n: number) => (plan.amountCents > 0 ? Math.min(100, Math.max(0, (n / plan.amountCents) * 100)) : 0);
  const unpaid = plan.bills.filter((b) => b.status === "due").length;
  return (
    <div className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="truncate font-semibold text-slate-900">
            {formatDate(plan.date)} <span className="font-normal text-slate-500">{relativeDays(plan.date, today)}</span>
          </p>
        </div>
        <LinkButton href={`/paydays/${plan.id}`} size="sm" variant={plan.leftCents === 0 ? "secondary" : "primary"}>
          {plan.leftCents === 0 ? "View plan" : "Plan it"}
        </LinkButton>
      </div>
      <p className="mt-3 flex items-baseline gap-2">
        <Money
          cents={Math.abs(plan.leftCents)}
          className={clsx(
            "text-2xl font-semibold tracking-tight",
            plan.leftCents < 0 ? "text-red-600" : plan.leftCents === 0 ? "text-good-700" : "text-slate-900",
          )}
        />
        <span className="text-sm text-slate-500">
          {plan.leftCents < 0 ? "over-assigned" : plan.leftCents === 0 ? "every dollar has a job" : "left to assign"}
        </span>
      </p>
      <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <span className="bg-slate-900" style={{ width: `${share(plan.billsCents)}%` }} />
        <span className="bg-good-500" style={{ width: `${share(plan.allocatedCents)}%` }} />
      </div>
      <p className="mt-2 text-sm text-slate-600">
        <Money cents={plan.billsCents} /> bills{plan.bills.length ? (unpaid ? ` (${unpaid} unpaid)` : " (all paid)") : ""} ·{" "}
        <Money cents={plan.allocatedCents} /> other jobs · <Money cents={plan.amountCents} /> paycheck
      </p>
    </div>
  );
}

function PaydayWidget({ ctx, plans }: WidgetData) {
  const current = currentPlan(plans, ctx.today);
  const next = nextPlan(plans, ctx.today);
  if (!current && !next) return null;
  return (
    <Card className="divide-y divide-slate-100 overflow-hidden">
      {current ? <PlanPanel plan={current} today={ctx.today} label="This paycheck" /> : null}
      {next ? <PlanPanel plan={next} today={ctx.today} label="Next payday" /> : null}
    </Card>
  );
}

async function NetWorthWidget({ ctx, range }: WidgetData) {
  const accounts = (await getAccounts(ctx.householdId)).filter((a) => !a.archived);
  if (!accounts.length) {
    return (
      <Widget title="Net worth" href="/accounts">
        <Empty href="/accounts/new" action="Add an account">
          Add your accounts, cards and loans to see what you have minus what you owe.
        </Empty>
      </Widget>
    );
  }
  return <NetWorthCard householdId={ctx.householdId} accounts={accounts} range={range} href="/" today={ctx.today} />;
}

function RecurringWidget({ ctx, plans, unassigned }: WidgetData) {
  const horizon = addDays(ctx.today, 14);
  const due = [...unassigned, ...plans.flatMap((p) => p.bills)]
    .filter((b) => b.status === "due" && b.dueDate <= horizon)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const shown = due.slice(0, 6);
  return (
    <Widget
      title="Recurring"
      href="/bills"
      value={<Money cents={due.reduce((n, b) => n + b.amountCents, 0)} />}
      note={due.length ? `${due.length} unpaid through ${formatDate(horizon, { weekday: false })}` : "Nothing unpaid in the next two weeks"}
    >
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {shown.map((bill) => (
          <li key={bill.id} className="flex min-h-16 items-center gap-1 py-1.5 pr-4 pl-1.5 sm:pr-5 sm:pl-2.5">
            <PaidToggle bill={bill} />
            <BillSummary bill={bill} today={ctx.today} href={`/bills/${bill.billId}`} />
            <BillAmount bill={bill} />
          </li>
        ))}
      </ul>
      {due.length > shown.length ? (
        <Link
          href="/bills"
          className="flex min-h-11 items-center justify-center border-t border-slate-100 text-sm font-medium text-brand-700"
        >
          {due.length - shown.length} more ›
        </Link>
      ) : null}
    </Widget>
  );
}

async function SpendingWidget({ ctx }: WidgetData) {
  const month = periodStart(ctx.today, "month");
  const before = periodStart(ctx.today, "month", -1);
  const rows = await getFlowTransactions(ctx.householdId, before, ctx.today);
  const now = cumulativeSpending(rows, month, ctx.today);
  const last = cumulativeSpending(rows, before, endOfMonth(before));
  const spent = now.at(-1) ?? 0;
  // The same number of days into last month, or all of it when it was shorter.
  const then = last[Math.min(now.length, last.length) - 1] ?? 0;
  if (!rows.length) {
    return (
      <Widget title="Spending" href="/cash-flow">
        <Empty href="/transactions/import" action="Upload CSV">
          Add transactions to see this month&apos;s spending against last month&apos;s.
        </Empty>
      </Widget>
    );
  }
  const [y, m] = ctx.today.split("-").map(Number);
  const length = Math.max(last.length, daysInMonth(y, m));
  return (
    <Widget
      title="Spending"
      href="/cash-flow"
      value={<Money cents={spent} />}
      note={
        then === 0 ? (
          "this month so far"
        ) : spent === then ? (
          "the same as this point last month"
        ) : (
          <>
            <Money cents={Math.abs(spent - then)} className="font-semibold text-slate-900" /> {spent < then ? "less" : "more"} than this
            point last month
          </>
        )
      }
    >
      <div className="px-4 pt-3 pb-5 sm:px-5">
        <LineChart
          zero
          label="Spending so far this month and last month"
          labels={Array.from({ length }, (_, i) => `Day ${i + 1}`)}
          series={[
            { name: "Last month", values: last, color: "var(--color-slate-400)", muted: true },
            { name: "This month", values: now, color: "var(--color-chart-2)", area: true },
          ]}
          className="h-44"
        />
      </div>
    </Widget>
  );
}

async function BudgetWidget({ ctx }: WidgetData) {
  const all = (await getEnvelopes(ctx.householdId, ctx.today, ctx.today)).filter((e) => !e.archived);
  const active = all.filter((e) => e.assignedCents || e.spentCents || e.availableCents);
  if (!active.length) {
    return (
      <Widget title="Budget" href="/budget">
        <Empty href="/paydays" action="Go to paydays">
          Give your money jobs on a payday&apos;s plan. Once that payday arrives, each category shows up here.
        </Empty>
      </Widget>
    );
  }
  // Overspent first, then where the most was spent.
  const shown = [...active]
    .sort((a, b) => Math.min(0, a.availableCents) - Math.min(0, b.availableCents) || b.spentCents - a.spentCents)
    .slice(0, 5);
  return (
    <Widget
      title="Budget"
      href="/budget"
      value={<Money cents={active.reduce((n, e) => n + e.availableCents, 0)} />}
      note="available across your categories"
    >
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {shown.map((e) => {
          const pot = e.availableCents + e.spentCents;
          const over = e.availableCents < 0;
          return (
            <li key={e.id} className="flex min-h-15 items-center gap-3 px-4 py-2 sm:px-5">
              <IconTile icon={e.icon} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-medium text-slate-900">{e.name}</span>
                  <span className={clsx("shrink-0 text-sm", over ? "font-semibold text-red-700" : "text-slate-600")}>
                    <Money cents={Math.abs(e.availableCents)} className={over ? "" : "font-semibold text-slate-900"} />{" "}
                    {over ? "over" : "left"}
                  </span>
                </span>
                <Meter
                  percent={e.spentCents <= 0 ? 0 : pot > 0 ? (e.spentCents / pot) * 100 : 100}
                  tone={over ? "over" : "good"}
                  className="mt-1.5"
                />
              </span>
            </li>
          );
        })}
      </ul>
    </Widget>
  );
}

async function TransactionsWidget({ ctx }: WidgetData) {
  const rows = await listTransactions(ctx.householdId, [], 5);
  return (
    <Widget title="Transactions" href="/transactions" note={rows.length ? "Most recent" : undefined}>
      {rows.length ? (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {rows.map((t) => (
            <TransactionRow key={t.id} t={t} detail={formatDate(t.date, { weekday: false })} />
          ))}
        </ul>
      ) : (
        <Empty href="/transactions" action="Add transactions">
          Type in a purchase, or upload a file from your bank.
        </Empty>
      )}
    </Widget>
  );
}

async function GoalsWidget({ ctx }: WidgetData) {
  const goals = await getGoals(ctx.householdId, ctx.today);
  return (
    <Widget title="Goals" href="/goals">
      {goals.length ? (
        <ul className="divide-y divide-slate-100 border-t border-slate-100">
          {goals.slice(0, 3).map((g) => (
            <li key={g.id}>
              <Link href={`/goals/${g.id}`} className="block px-4 py-3 hover:bg-slate-50 sm:px-5">
                <GoalSummary goal={g} compact />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty href="/goals/new" action="Add a goal">
          Pick something to save for and see what to put aside each payday.
        </Empty>
      )}
    </Widget>
  );
}

async function DebtWidget({ ctx }: WidgetData) {
  const debts = await getDebts(ctx.householdId, ctx.today);
  if (!debts.length) return null;
  const owed = debts.reduce((n, d) => n + Math.max(0, d.owedCents), 0);
  const start = debts.reduce((n, d) => n + Math.max(0, d.startCents), 0);
  return (
    <Widget title="Debt payoff" href="/debt" value={<Money cents={owed} />} note="left to pay">
      {start > 0 ? (
        <div className="px-4 pb-5 sm:px-5">
          <Meter percent={percentPaid(owed, start)} className="h-2" />
          <p className="mt-2 text-sm text-slate-600">
            {owed <= start ? (
              <>
                <Money cents={start - owed} /> paid of <Money cents={start} />
              </>
            ) : (
              <>
                <Money cents={owed - start} /> more than you started with
              </>
            )}
          </p>
        </div>
      ) : null}
    </Widget>
  );
}

export const WIDGET_VIEWS: Record<WidgetId, (props: WidgetData) => ReactNode | Promise<ReactNode>> = {
  payday: PaydayWidget,
  "net-worth": NetWorthWidget,
  recurring: RecurringWidget,
  spending: SpendingWidget,
  budget: BudgetWidget,
  transactions: TransactionsWidget,
  goals: GoalsWidget,
  debt: DebtWidget,
};
