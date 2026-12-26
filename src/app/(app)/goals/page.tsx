import Link from "next/link";
import { requireContext } from "@/lib/auth";
import { getDebts } from "@/lib/accounts";
import { percentPaid } from "@/lib/debt";
import { getGoals } from "@/lib/goals";
import { GoalSummary } from "@/components/goal-summary";
import { Card, EmptyState, IconTile, LinkButton, Meter, Money, PageHeader } from "@/components/ui";

export const metadata = { title: "Goals" };

export default async function GoalsPage() {
  const ctx = await requireContext();
  const [goals, debts] = await Promise.all([
    getGoals(ctx.householdId, ctx.today),
    getDebts(ctx.householdId, ctx.today),
  ]);
  const add = <LinkButton href="/goals/new">Add a goal</LinkButton>;
  const saved = goals.reduce((n, g) => n + Math.max(0, g.savedCents), 0);
  const target = goals.reduce((n, g) => n + g.targetCents, 0);

  return (
    <>
      <PageHeader
        wide={goals.length > 0}
        title="Goals"
        subtitle={
          goals.length ? (
            <>
              <Money cents={saved} /> saved of <Money cents={target} />
            </>
          ) : undefined
        }
        action={goals.length ? add : undefined}
      />
      {goals.length ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {goals.map((g) => (
            <li key={g.id}>
              <Link href={`/goals/${g.id}`} className="block h-full">
                <Card className="h-full p-4 transition-shadow hover:shadow-md sm:p-5">
                  <GoalSummary goal={g} />
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="What are you saving for?" action={add}>
          Set an amount and a date for a trip, a cushion or a down payment. Payday works out how much to put aside each
          payday to get there.
        </EmptyState>
      )}
      {debts.length ? (
        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Paying down</h2>
            <LinkButton href="/debt" variant="secondary" size="sm">
              Payoff plan
            </LinkButton>
          </div>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {debts.map((d) => (
              <li key={d.id}>
                <Link href={`/accounts/${d.id}`} className="block">
                  <Card className="p-4 transition-shadow hover:shadow-md sm:p-5">
                    <span className="flex items-center gap-3">
                      <IconTile icon="💳" />
                      <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">{d.name}</span>
                      <span className="shrink-0 text-right">
                        <Money cents={Math.max(0, d.owedCents)} className="block font-semibold text-slate-900" />
                        <span className="block text-sm text-slate-500">{d.owedCents > 0 ? "left to pay" : "paid off"}</span>
                      </span>
                    </span>
                    <Meter percent={percentPaid(d.owedCents, d.startCents)} className="mt-3 h-2" />
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
