import type { ReactNode } from "react";
import Link from "next/link";
import { Banknote, Car, CreditCard, HandCoins, House, Landmark, LineChart, PiggyBank, type LucideIcon } from "lucide-react";
import type { AccountType } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { ACCOUNT_GROUPS, ACCOUNT_TYPE_LABELS, isDebtType } from "@/lib/account-types";
import { getAccounts, getBalanceHistory, type AccountWithBalance } from "@/lib/accounts";
import { relativeDays } from "@/lib/dates";
import { Sparkline } from "@/components/charts";
import { BalanceCard, readRange } from "@/components/net-worth-card";
import { Card, EmptyState, IconTile, LinkButton, Money, PageHeader } from "@/components/ui";

export const metadata = { title: "Accounts" };

const ICONS: Record<AccountType, LucideIcon> = {
  checking: Landmark,
  savings: PiggyBank,
  cash: Banknote,
  investment: LineChart,
  property: House,
  credit: CreditCard,
  loan: HandCoins,
};

const total = (items: AccountWithBalance[]) => items.reduce((n, a) => n + a.balanceCents, 0);
/** Debts are shown as a positive "you owe". */
const shown = (cents: number, debt: boolean) => (debt ? 0 - cents : cents);

function AccountRow({ account: a, trend, today }: { account: AccountWithBalance; trend?: number[]; today: string }) {
  const debt = isDebtType(a.type);
  const Icon = a.type === "property" && /\b(car|truck|auto|vehicle|motorcycle)\b/i.test(a.name) ? Car : ICONS[a.type];
  return (
    <li>
      <Link href={`/accounts/${a.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-slate-50 sm:px-5">
        <IconTile icon={<Icon className="size-4.5 text-slate-600" />} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-slate-900">{a.name}</span>
          <span className="block truncate text-sm text-slate-500">
            {ACCOUNT_TYPE_LABELS[a.type]}
            {a.checkedOn ? ` · checked ${relativeDays(a.checkedOn, today)}` : ""}
          </span>
        </span>
        {trend && trend.length > 1 ? (
          <Sparkline values={trend.map((v) => shown(v, debt))} className="hidden h-7 w-24 shrink-0 sm:block" />
        ) : null}
        <Money
          cents={shown(a.balanceCents, debt)}
          className={!debt && a.balanceCents < 0 ? "shrink-0 font-semibold text-red-600" : "shrink-0 font-semibold text-slate-900"}
        />
      </Link>
    </li>
  );
}

function GroupCard({ title, amount, children }: { title: string; amount?: ReactNode; children: ReactNode }) {
  return (
    <Card className="overflow-hidden">
      <div className="flex items-baseline justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {amount}
      </div>
      <ul className="divide-y divide-slate-100">{children}</ul>
    </Card>
  );
}

/** One side of the summary: a total, a bar split by kind of account, and what each part is worth. */
function SummarySide({ title, groups }: { title: string; groups: { title: string; color: string; cents: number }[] }) {
  const sum = groups.reduce((n, g) => n + g.cents, 0);
  const bar = groups.filter((g) => g.cents > 0);
  return (
    <div>
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-slate-900">{title}</span>
        <Money cents={sum} className="font-semibold text-slate-900" />
      </p>
      <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        {bar.map((g) => (
          <span key={g.title} style={{ flexGrow: g.cents, background: g.color }} />
        ))}
      </div>
      <ul className="mt-2.5 space-y-1.5 text-sm">
        {groups.map((g) => (
          <li key={g.title} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: g.color }} aria-hidden />
            <span className="text-slate-600">{g.title}</span>
            <Money cents={g.cents} className="ml-auto font-medium text-slate-900" />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default async function AccountsPage({ searchParams }: { searchParams: Promise<{ range?: string | string[] }> }) {
  const ctx = await requireContext();
  const range = readRange((await searchParams).range);
  const rows = await getAccounts(ctx.householdId);
  const open = rows.filter((a) => !a.archived);
  const archived = rows.filter((a) => a.archived);
  const add = <LinkButton href="/accounts/new">Add account</LinkButton>;

  if (rows.length === 0) {
    return (
      <>
        <PageHeader title="Accounts" />
        <EmptyState title="No accounts yet" action={add}>
          Add each place your money lives, and each card or loan you owe on. You will see your net worth, and when your
          debts will be gone.
        </EmptyState>
      </>
    );
  }

  const [history, month] = await Promise.all([
    getBalanceHistory(ctx.householdId, open, ctx.today, range),
    getBalanceHistory(ctx.householdId, open, ctx.today, "1M"),
  ]);
  const groups = ACCOUNT_GROUPS.map((g) => ({ ...g, items: open.filter((a) => g.types.includes(a.type)) })).filter(
    (g) => g.items.length,
  );
  const side = (debt: boolean) =>
    groups.filter((g) => g.debt === debt).map((g) => ({ ...g, cents: shown(total(g.items), debt) }));

  return (
    <>
      <PageHeader
        wide
        title="Accounts"
        action={
          <>
            {open.length > 1 ? (
              <LinkButton href="/accounts/transfer" variant="secondary">
                Move money
              </LinkButton>
            ) : null}
            {add}
          </>
        }
      />
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-5">
          <BalanceCard
            title="Net worth"
            history={history}
            values={history.totals}
            range={range}
            href="/accounts"
            today={ctx.today}
          />
          {groups.map((g) => (
            <GroupCard
              key={g.title}
              title={g.title}
              amount={<Money cents={shown(total(g.items), g.debt)} className="font-semibold text-slate-900" />}
            >
              {g.items.map((a) => (
                <AccountRow key={a.id} account={a} trend={month.byAccount.get(a.id)} today={ctx.today} />
              ))}
            </GroupCard>
          ))}
          {archived.length ? (
            <GroupCard title="Archived" amount={<span className="text-sm text-slate-500">Not counted</span>}>
              {archived.map((a) => (
                <AccountRow key={a.id} account={a} today={ctx.today} />
              ))}
            </GroupCard>
          ) : null}
        </div>
        <Card className="space-y-6 p-4 sm:p-5 lg:sticky lg:top-8">
          <h2 className="text-base font-semibold text-slate-900">Summary</h2>
          {side(false).length ? <SummarySide title="What you have" groups={side(false)} /> : null}
          {side(true).length ? (
            <>
              <SummarySide title="What you owe" groups={side(true)} />
              <LinkButton href="/debt" variant="secondary" className="w-full">
                Payoff plan
              </LinkButton>
            </>
          ) : null}
        </Card>
      </div>
    </>
  );
}
