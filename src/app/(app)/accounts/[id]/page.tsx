import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { transactions } from "@/db/schema";
import { ACCOUNT_TYPE_LABELS, isDebtType } from "@/lib/account-types";
import { getAccounts, getBalanceHistory, getDebts } from "@/lib/accounts";
import { requireContext } from "@/lib/auth";
import { diffDays, formatDate } from "@/lib/dates";
import { percentPaid } from "@/lib/debt";
import { centsToInput } from "@/lib/money";
import { ActionForm, SubmitButton } from "@/components/client";
import { LineChart } from "@/components/charts";
import { readRange } from "@/components/net-worth-card";
import { TransactionRow } from "@/components/transaction-row";
import { Badge, Card, CardHeader, LinkButton, Meter, Money, MoneyInput, PageHeader, Rows, Segmented } from "@/components/ui";
import { UUID_RE } from "../../settings/shared";
import { RANGES } from "@/lib/net-worth";
import { listTransactions } from "../../transactions/rows";
import { updateBalance } from "../actions";

export const metadata = { title: "Account" };

/** After this long without a check, suggest one: interest makes debts drift. */
const STALE_DAYS = 35;

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ range?: string | string[] }>;
}) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const range = readRange((await searchParams).range);
  const all = await getAccounts(ctx.householdId);
  const account = all.find((a) => a.id === id);
  if (!account) notFound();

  const [debts, recent, history] = await Promise.all([
    getDebts(ctx.householdId, ctx.today, all),
    listTransactions(ctx.householdId, [eq(transactions.accountId, id)], 10),
    getBalanceHistory(ctx.householdId, [account], ctx.today, range),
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
                <Meter percent={percentPaid(debt.owedCents, debt.startCents)} className="mt-3" />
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

      {history.dates.length > 1 ? (
        <Card className="mb-5 p-4 sm:p-5">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">{isDebt ? "What you owed" : "Balance"} over time</h2>
            <Segmented
              label="Time range"
              size="sm"
              items={RANGES.map((r) => ({ label: r, href: `/accounts/${id}?range=${r}`, active: r === range }))}
            />
          </div>
          <LineChart
            label={`${account.name} over time`}
            labels={history.dates.map(day)}
            series={[
              {
                name: isDebt ? "You owed" : "Balance",
                values: isDebt ? history.totals.map((v) => 0 - v) : history.totals,
                color: "var(--color-chart-1)",
                area: true,
              },
            ]}
            className="h-44"
          />
        </Card>
      ) : null}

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
            <TransactionRow key={t.id} t={t} detail={day(t.date)} />
          ))}
        </Rows>
        <div className="h-2" />
      </Card>
    </>
  );
}
