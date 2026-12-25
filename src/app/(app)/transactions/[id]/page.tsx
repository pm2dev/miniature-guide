import { notFound } from "next/navigation";
import { and, asc, eq, gte, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { billOccurrences, bills, transactions } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { addDays, formatDate } from "@/lib/dates";
import { centsToInput, formatCents } from "@/lib/money";
import { ConfirmSubmit } from "@/components/client";
import { Card, PageHeader } from "@/components/ui";
import { deleteTransaction, updateTransaction } from "../actions";
import { getChoices } from "../data";
import { isUUID } from "../ids";
import { TransactionForm } from "../transaction-form";
import { TransferDetails } from "./transfer-details";

export const metadata = { title: "Edit transaction" };

export default async function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!isUUID(id)) notFound();

  const [txn] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.householdId, ctx.householdId)));
  if (!txn) notFound();
  if (txn.transferId) return <TransferDetails txn={txn} />;

  const inWindow = and(
    eq(billOccurrences.status, "due"),
    gte(billOccurrences.dueDate, addDays(txn.date, -30)),
    lte(billOccurrences.dueDate, addDays(txn.date, 30)),
  );
  const [choices, occurrences] = await Promise.all([
    getChoices(ctx.householdId),
    db
      .select({
        id: billOccurrences.id,
        name: bills.name,
        dueDate: billOccurrences.dueDate,
        amountCents: billOccurrences.amountCents,
      })
      .from(billOccurrences)
      .innerJoin(bills, eq(bills.id, billOccurrences.billId))
      .where(
        and(
          eq(billOccurrences.householdId, ctx.householdId),
          eq(bills.householdId, ctx.householdId),
          txn.billOccurrenceId ? or(eq(billOccurrences.id, txn.billOccurrenceId), inWindow) : inWindow,
        ),
      )
      .orderBy(asc(billOccurrences.dueDate), asc(bills.name)),
  ]);

  return (
    <>
      <PageHeader back={{ href: "/transactions", label: "Transactions" }} title="Edit transaction" />
      <Card className="p-4 sm:p-5">
        <TransactionForm
          // Remount after a save so the fields show the stored values.
          key={JSON.stringify(txn)}
          action={updateTransaction.bind(null, txn.id)}
          accounts={choices.accounts.filter((a) => !a.archived || a.id === txn.accountId)}
          categories={choices.categories.filter((c) => !c.archived || c.id === txn.categoryId)}
          bills={occurrences.map((o) => ({
            id: o.id,
            label: `${o.name} · due ${formatDate(o.dueDate, { weekday: false })} · ${formatCents(o.amountCents)}`,
          }))}
          submitLabel="Save changes"
          values={{
            date: txn.date,
            payee: txn.payee,
            amount: centsToInput(Math.abs(txn.amountCents)),
            direction: txn.amountCents > 0 ? "in" : "out",
            accountId: txn.accountId,
            categoryId: txn.categoryId ?? "",
            memo: txn.memo ?? "",
            billOccurrenceId: txn.billOccurrenceId ?? "",
          }}
        />
      </Card>
      <form action={deleteTransaction.bind(null, txn.id)} className="mt-4">
        <ConfirmSubmit confirmText="Tap again to delete">Delete transaction</ConfirmSubmit>
      </form>
    </>
  );
}
