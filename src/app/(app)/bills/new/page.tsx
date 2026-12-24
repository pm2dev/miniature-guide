import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { createBill } from "../actions";
import { BillForm } from "../bill-form";

export const metadata = { title: "Add a bill" };

export default async function NewBillPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string | string[] }>;
}) {
  const ctx = await requireContext();
  const subscription = (await searchParams).kind === "subscription";
  const accountRows = await db
    .select({ id: accounts.id, name: accounts.name })
    .from(accounts)
    .where(and(eq(accounts.householdId, ctx.householdId), eq(accounts.archived, false)))
    .orderBy(asc(accounts.name));

  return (
    <>
      <PageHeader
        back={{ href: subscription ? "/bills?kind=subscription" : "/bills", label: "Bills" }}
        title={subscription ? "Add a subscription" : "Add a bill"}
        subtitle="Payday will set it aside from the right paycheck."
      />
      <BillForm
        action={createBill}
        defaultKind={subscription ? "subscription" : "bill"}
        today={ctx.today}
        accounts={accountRows}
        submitLabel={subscription ? "Add subscription" : "Add bill"}
      />
    </>
  );
}
