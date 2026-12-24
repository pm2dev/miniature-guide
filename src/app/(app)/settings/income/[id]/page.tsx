import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { incomeSources } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { ConfirmSubmit } from "@/components/client";
import { Card, PageHeader } from "@/components/ui";
import { UUID_RE } from "../../shared";
import { deleteIncome, updateIncome } from "../actions";
import { IncomeForm } from "../income-form";

export const metadata = { title: "Edit paycheck" };

export default async function EditIncomePage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [source] = await db
    .select()
    .from(incomeSources)
    .where(and(eq(incomeSources.id, id), eq(incomeSources.householdId, ctx.householdId)));
  if (!source) notFound();

  return (
    <>
      <PageHeader back={{ href: "/settings/income", label: "Paychecks" }} title="Edit paycheck" />
      <IncomeForm action={updateIncome.bind(null, source.id)} source={source} today={ctx.today} />
      <Card className="mt-5 p-4 sm:p-5">
        <p className="mb-3 text-sm text-slate-600">
          Deleting removes the upcoming paydays you have not planned or changed. Past paydays stay in your history.
        </p>
        <form action={deleteIncome.bind(null, source.id)}>
          <ConfirmSubmit confirmText="Tap again to delete">Delete paycheck</ConfirmSubmit>
        </form>
      </Card>
    </>
  );
}
