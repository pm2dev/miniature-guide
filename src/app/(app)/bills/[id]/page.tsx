import { notFound } from "next/navigation";
import clsx from "clsx";
import { and, asc, eq, gte, or } from "drizzle-orm";
import { db } from "@/db";
import { accounts, billOccurrences, bills } from "@/db/schema";
import { isDebtType } from "@/lib/account-types";
import { requireContext } from "@/lib/auth";
import { addDays, formatDate, relativeDays } from "@/lib/dates";
import { syncSchedule } from "@/lib/plan";
import { FREQUENCY_LABELS } from "@/lib/schedule";
import { PaidToggle } from "@/components/bill-row";
import { ConfirmSubmit, SubmitButton } from "@/components/client";
import { Badge, Card, CardHeader, Money, PageHeader, Row, Rows } from "@/components/ui";
import { setOccurrenceStatus } from "../../paydays/actions";
import { deleteBill, setBillActive, updateBill } from "../actions";
import { BillForm } from "../bill-form";

export const metadata = { title: "Edit bill" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const [bill] = await db
    .select()
    .from(bills)
    .where(and(eq(bills.id, id), eq(bills.householdId, ctx.householdId)));
  if (!bill) notFound();

  await syncSchedule(ctx.householdId, ctx.today);

  const [dates, accountRows] = await Promise.all([
    db
      .select()
      .from(billOccurrences)
      .where(
        and(
          eq(billOccurrences.householdId, ctx.householdId),
          eq(billOccurrences.billId, id),
          gte(billOccurrences.dueDate, addDays(ctx.today, -60)),
        ),
      )
      .orderBy(asc(billOccurrences.dueDate))
      .limit(12),
    db
      .select({ id: accounts.id, name: accounts.name, type: accounts.type })
      .from(accounts)
      .where(
        and(
          eq(accounts.householdId, ctx.householdId),
          // Keep the chosen accounts listed even if they were archived since.
          or(
            eq(accounts.archived, false),
            bill.accountId ? eq(accounts.id, bill.accountId) : undefined,
            bill.debtAccountId ? eq(accounts.id, bill.debtAccountId) : undefined,
          ),
        ),
      )
      .orderBy(asc(accounts.name)),
  ]);

  return (
    <>
      <PageHeader
        back={{ href: "/bills", label: "Bills" }}
        title={bill.name}
        subtitle={
          <>
            <Money cents={bill.amountCents} /> · {FREQUENCY_LABELS[bill.frequency]}
            {bill.active ? "" : " · Paused"}
            {bill.url && /^https?:\/\//i.test(bill.url) ? (
              <>
                <br />
                <a
                  href={bill.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center font-medium text-brand-700"
                >
                  Open website ↗
                </a>
              </>
            ) : null}
          </>
        }
      />

      <Card className="mb-5">
        <CardHeader
          title="Upcoming and recent"
          subtitle={
            dates.length
              ? "Tap the circle when you have paid one."
              : bill.active
                ? "There are no due dates in the next few months."
                : "This is paused, so no new due dates are being added."
          }
        />
        <Rows className="mt-2">
          {dates.map((d) => {
            const skipped = d.status === "skipped";
            const overdue = d.status === "due" && d.dueDate < ctx.today;
            return (
              <Row key={d.id} className="!gap-2 !pl-2 sm:!pl-3">
                {skipped ? (
                  <span className="size-11 shrink-0" aria-hidden />
                ) : (
                  <PaidToggle bill={{ id: d.id, status: d.status, name: `${bill.name} due ${formatDate(d.dueDate)}` }} />
                )}
                <div className="min-w-0 flex-1">
                  <p className={clsx("font-medium", d.status === "due" ? "text-slate-900" : "text-slate-500")}>
                    {formatDate(d.dueDate, { year: d.dueDate.slice(0, 4) !== ctx.today.slice(0, 4) })}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {d.status === "paid" ? (
                      <Badge tone="green">Paid</Badge>
                    ) : skipped ? (
                      <Badge>Skipped</Badge>
                    ) : overdue ? (
                      <Badge tone="red">Overdue</Badge>
                    ) : (
                      `Due ${relativeDays(d.dueDate, ctx.today)}`
                    )}
                  </p>
                </div>
                <Money
                  cents={d.amountCents}
                  className={clsx("shrink-0 font-semibold", d.status === "due" ? "text-slate-900" : "text-slate-400")}
                />
                <div className="flex w-20 shrink-0 justify-end">
                  {d.status === "paid" ? null : (
                    <form action={setOccurrenceStatus.bind(null, d.id, skipped ? "due" : "skipped")}>
                      <SubmitButton variant="ghost" className="!px-2">
                        {skipped ? "Unskip" : "Skip"}
                      </SubmitButton>
                    </form>
                  )}
                </div>
              </Row>
            );
          })}
        </Rows>
        <div className="h-3" />
      </Card>

      <h2 className="mb-2 text-base font-semibold text-slate-900">Details</h2>
      {/* The key remounts the form if a different bill is shown. */}
      <BillForm
        key={bill.id}
        action={updateBill.bind(null, bill.id)}
        bill={bill}
        today={ctx.today}
        accounts={accountRows.filter((a) => a.type !== "loan" || a.id === bill.accountId)}
        debts={accountRows.filter((a) => isDebtType(a.type))}
        submitLabel="Save changes"
      />

      <Card className="mt-5 space-y-4 p-4 sm:p-5">
        <div>
          <p className="mb-2 text-[15px] text-slate-600">
            {bill.active
              ? "Pausing stops new due dates from being added. You can resume at any time."
              : "Resume to start adding due dates again."}
          </p>
          <form action={setBillActive.bind(null, bill.id, !bill.active)}>
            <SubmitButton variant="secondary" pendingText="Saving…">
              {bill.active ? "Pause" : "Resume"}
            </SubmitButton>
          </form>
        </div>
        <div className="border-t border-slate-100 pt-4">
          <p className="mb-2 text-[15px] text-slate-600">
            Deleting also removes its payment history. This cannot be undone.
          </p>
          <form action={deleteBill.bind(null, bill.id)}>
            <ConfirmSubmit confirmText="Tap again to delete">Delete</ConfirmSubmit>
          </form>
        </div>
      </Card>
    </>
  );
}
