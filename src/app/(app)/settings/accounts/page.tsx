import { asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, transactions } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { Card, CardHeader, EmptyState, LinkButton, Money, PageHeader, Rows } from "@/components/ui";
import { BACK_TO_SETTINGS, LinkRow } from "../shared";
import { ACCOUNT_TYPE_LABELS } from "./account-form";

export const metadata = { title: "Accounts" };

export default async function AccountsPage() {
  const ctx = await requireContext();
  const [rows, sums] = await Promise.all([
    db.select().from(accounts).where(eq(accounts.householdId, ctx.householdId)).orderBy(asc(accounts.createdAt)),
    db
      .select({
        accountId: transactions.accountId,
        cents: sql<number>`sum(${transactions.amountCents})`.mapWith(Number),
      })
      .from(transactions)
      .where(eq(transactions.householdId, ctx.householdId))
      .groupBy(transactions.accountId),
  ]);
  const byAccount = new Map(sums.map((s) => [s.accountId, s.cents]));
  const withBalance = rows.map((a) => ({ ...a, balanceCents: a.startingBalanceCents + (byAccount.get(a.id) ?? 0) }));
  const open = withBalance.filter((a) => !a.archived);
  const archived = withBalance.filter((a) => a.archived);
  const total = open.reduce((n, a) => n + a.balanceCents, 0);
  const add = <LinkButton href="/settings/accounts/new">Add account</LinkButton>;

  const list = (items: typeof withBalance) => (
    <Rows>
      {items.map((a) => (
        <LinkRow key={a.id} href={`/settings/accounts/${a.id}`}>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold text-slate-900">{a.name}</span>
            <span className="block text-sm text-slate-500">{ACCOUNT_TYPE_LABELS[a.type]}</span>
          </span>
          <Money
            cents={a.balanceCents}
            className={a.balanceCents < 0 ? "font-semibold text-red-600" : "font-semibold text-slate-900"}
          />
        </LinkRow>
      ))}
    </Rows>
  );

  return (
    <>
      <PageHeader back={BACK_TO_SETTINGS} title="Accounts" action={rows.length ? add : undefined} />
      {rows.length === 0 ? (
        <EmptyState title="No accounts yet" action={add}>
          Add the accounts your money lives in so you can upload transactions and see balances.
        </EmptyState>
      ) : null}
      {open.length ? (
        <Card className="overflow-hidden">
          {list(open)}
          <div className="flex min-h-14 items-center justify-between border-t border-slate-200 px-4 font-bold text-slate-900 sm:px-5">
            <span>Total</span>
            <Money cents={total} className={total < 0 ? "text-red-600" : undefined} />
          </div>
        </Card>
      ) : null}
      {archived.length ? (
        <Card className="mt-5 overflow-hidden">
          <CardHeader title="Archived" subtitle="These are not counted in the total." />
          <div className="mt-2">{list(archived)}</div>
        </Card>
      ) : null}
    </>
  );
}
