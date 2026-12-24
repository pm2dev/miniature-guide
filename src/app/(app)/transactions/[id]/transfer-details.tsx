import { eq, and } from "drizzle-orm";
import { db } from "@/db";
import { accounts, billOccurrences, type transactions } from "@/db/schema";
import { formatDate } from "@/lib/dates";
import { ConfirmSubmit } from "@/components/client";
import { Card, LinkButton, Money, PageHeader } from "@/components/ui";
import { deleteTransaction } from "../actions";

/**
 * Shown instead of the edit form for transfers and debt payments. They have a
 * matching entry elsewhere, so they are removed and recorded again, not edited.
 */
export async function TransferDetails({ txn }: { txn: typeof transactions.$inferSelect }) {
  const [[account], [occurrence]] = await Promise.all([
    db
      .select({ name: accounts.name })
      .from(accounts)
      .where(and(eq(accounts.id, txn.accountId), eq(accounts.householdId, txn.householdId))),
    txn.billOccurrenceId
      ? db
          .select({ billId: billOccurrences.billId })
          .from(billOccurrences)
          .where(and(eq(billOccurrences.id, txn.billOccurrenceId), eq(billOccurrences.householdId, txn.householdId)))
      : Promise.resolve([]),
  ]);
  return (
    <>
      <PageHeader back={{ href: "/transactions", label: "Transactions" }} title={txn.payee} />
      <Card className="p-4 sm:p-5">
        <Money cents={txn.amountCents} signed className="text-3xl font-bold" />
        <p className="mt-1 text-[15px] text-slate-600">
          {formatDate(txn.date, { year: true })} · {account?.name}
        </p>
        {txn.memo ? <p className="mt-2 text-[15px] text-slate-700">{txn.memo}</p> : null}
        <div className="mt-4 border-t border-slate-100 pt-4">
          {occurrence ? (
            <>
              <p className="mb-3 text-sm text-slate-600">
                This was added when you marked the bill paid. To remove it, mark that due date as not paid.
              </p>
              <LinkButton href={`/bills/${occurrence.billId}`} variant="secondary">
                Go to the bill
              </LinkButton>
            </>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-600">
                To change it, delete it and record it again. Deleting removes it from both accounts.
              </p>
              <form action={deleteTransaction.bind(null, txn.id)}>
                <ConfirmSubmit confirmText="Tap again to delete">Delete</ConfirmSubmit>
              </form>
            </>
          )}
        </div>
      </Card>
    </>
  );
}
