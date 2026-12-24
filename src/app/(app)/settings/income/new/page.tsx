import { requireContext } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { createIncome } from "../actions";
import { IncomeForm } from "../income-form";

export const metadata = { title: "Add paycheck" };

export default async function NewIncomePage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader back={{ href: "/settings/income", label: "Paychecks" }} title="Add paycheck" />
      <IncomeForm action={createIncome} today={ctx.today} />
    </>
  );
}
