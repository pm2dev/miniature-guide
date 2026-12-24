import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories, transactions } from "@/db/schema";
import { ACCOUNT_TYPE_LABELS, isDebtType } from "@/lib/account-types";
import { getAccounts, getDebts } from "@/lib/accounts";
import { requireContext } from "@/lib/auth";
import { diffDays, formatDate } from "@/lib/dates";
import { percentPaid } from "@/lib/debt";
import { centsToInput } from "@/lib/money";
import { ActionForm, SubmitButton } from "@/components/client";
import { Badge, Card, CardHeader, LinkButton, Money, MoneyInput, PageHeader, Rows } from "@/components/ui";
import { UUID_RE } from "../../settings/shared";
import { updateBalance } from "../actions";
import { ProgressBar } from "../progress-bar";

export const metadata = { title: "Account" };

/** After this long without a check, suggest one: interest makes debts drift. */
const STALE_DAYS = 35;

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const all = await getAccounts(ctx.householdId);
  const account = all.find((a) => a.id === id);
  if (!account) notFound();

  const [debts, recent] = await Promise.all([
    getDebts(ctx.householdId, ctx.today, all),
    db
      .select({
        id: transactions.id,
        date: transactions.date,
        payee: transactions.payee,
        amountCents: transactions.amountCents,
        transferId: transactions.transferId,
        categoryName: categories.name,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(and(eq(transactions.householdId, ctx.householdId), eq(transactions.accountId, id)))
      .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
      .limit(10),
  ]);
  const isDebt = isDebtType(account.type);
  const debt = debts.find((d) => d.id === id);
  const shown = isDebt ? 0 - account.balanceCents : account.balanceCents;
  const paidOff = isDebt && shown <= 0;
  const stale = isDebt && !paidOff && (!account.checkedOn || diffDays(ctx.today, account.checkedOn) > STALE_DAYS);
  const day = (d: string) => formatDate(d, { weekday: false, year: d.slice(0, 4) !== ctx.today.slice(0, 4) });

  return (
    <>
      <PageHeader
        back={{ href: "/accounts", label: "Accounts" }}
        title={account.name}
        subtitle={`${ACCOUNT_TYPE_LABELS[account.type]}${account.archived ? " · Archived" : ""}`}
        action={
          <LinkButton href={`/accounts/${id}/edit`} variant="secondary">
            Edit
          </LinkButton>
        }
      />

      <Card className="mb-5 p-4 sm:p-5">
        <p className="text-sm font-medium text-slate-500">
          {!isDebt ? "Balance" : shown < 0 ? "Overpaid by" : "You owe"}
        </p>
        <p className="text-4xl font-bold tracking-tight text-slate-900">
          <Money cents={isDebt ? Math.abs(shown) : shown} className={!isDebt && shown < 0 ? "text-red-600" : undefined} />
        </p>
        {debt ? (
          <>
            {debt.startCents > 0 ? (
              <>
                <ProgressBar percent={percentPaid(debt.owedCents, debt.startCents)} className="mt-3" />
                <p className="mt-1.5 text-sm text-slate-600">
                  {paidOff ? (
                    <Badge tone="green">Paid off</Badge>
                  ) : debt.owedCents > debt.startCents ? (
                    <>
                      <Money cents={debt.owedCents - debt.startCents} /> more than the <Money cents={debt.startCents} />{" "}
                      you started with
                    </>
                  ) : (
                    <>
                      <Money cents={debt.startCents - debt.owedCents} /> paid of <Money cents={debt.startCents} />
                    </>
                  )}
                </p>
              </>
            ) : null}
            <p className="mt-3 text-[15px] text-slate-700">
              {debt.aprBps === null ? "No interest rate entered" : `${centsToInput(debt.aprBps)}% APR`} ·{" "}
              {debt.paymentCents ? (
                <>
                  <Money cents={debt.paymentCents} /> a month
                </>
              ) : (
                "No payment entered"
              )}
            </p>
            {debt.linkedBills.length ? (
              <p className="mt-1 text-sm text-slate-600">
                Paid by{" "}
                {debt.linkedBills.map((b, i) => (
                  <span key={b.id}>
                    {i ? ", " : ""}
                    <Link href={`/bills/${b.id}`} className="font-medium text-brand-700">
                      {b.name}
                    </Link>
                  </span>
                ))}
                . Marking it paid lowers this balance.
              </p>
            ) : null}
          </>
        ) : null}
        {account.archived ? null : (
          <div className="mt-4 flex flex-wrap gap-2">
            {isDebt ? (
              <>
                {paidOff ? null : <LinkButton href={`/accounts/transfer?to=${id}`}>Record a payment</LinkButton>}
                {debt && !debt.linkedBills.length && !paidOff ? (
                  <LinkButton href={`/bills/new?debt=${id}`} variant="secondary">
                    Add its payment as a bill
                  </LinkButton>
                ) : null}
              </>
            ) : all.filter((a) => !a.archived).length > 1 ? (
              <LinkButton href={`/accounts/transfer?from=${id}`} variant="secondary">
                Move money
              </LinkButton>
            ) : null}
          </div>
        )}
      </Card>

      <Card className="mb-5 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-slate-900">Update balance</h2>
        <p className="mt-0.5 mb-3 text-sm text-slate-500">
          {account.checkedOn ? `Last checked ${day(account.checkedOn)}. ` : ""}
          {isDebt
            ? "Interest is not added for you, so copy what you owe from each new statement."
            : "If this does not match your bank, enter what the bank shows now."}
        </p>
        {stale ? (
          <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm font-medium text-amber-800">
            This may be out of date. Check it against your latest statement.
          </p>
        ) : null}
        <ActionForm action={updateBalance.bind(null, id)} resetOnSuccess className="flex flex-wrap items-start gap-2">
          <MoneyInput
            name="balance"
            inputMode="text"
            required
            aria-label={isDebt ? "What you owe now" : "Balance now"}
            placeholder={centsToInput(shown)}
            className="min-w-40 flex-1"
          />
          <SubmitButton variant="secondary" pendingText="Saving…">
            Update
          </SubmitButton>
        </ActionForm>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader
          title="Recent activity"
          subtitle={recent.length ? undefined : "Nothing yet."}
          action={
            recent.length ? (
              <LinkButton href={`/transactions?account=${id}`} variant="secondary" size="sm">
                See all
              </LinkButton>
            ) : undefined
          }
        />
        <Rows className="mt-2">
          {recent.map((t) => (
            <li key={t.id}>
              <Link href={`/transactions/${t.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-slate-50 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{t.payee}</span>
                  <span className="block text-sm text-slate-500">
                    {day(t.date)}
                    {t.categoryName ? ` · ${t.categoryName}` : ""}
                  </span>
                </span>
                <Money cents={t.amountCents} signed className="shrink-0 font-semibold" />
              </Link>
            </li>
          ))}
        </Rows>
        <div className="h-2" />
      </Card>
    </>
  );
}
