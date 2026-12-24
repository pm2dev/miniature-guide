import { requireContext } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { getChoices } from "../data";
import { NoAccounts } from "../no-accounts";
import { ImportForm } from "./import-form";

export const metadata = { title: "Upload CSV" };

export default async function ImportPage() {
  const ctx = await requireContext();
  const accounts = (await getChoices(ctx.householdId)).accounts.filter((a) => !a.archived);

  return (
    <>
      <PageHeader
        back={{ href: "/transactions", label: "Transactions" }}
        title="Upload CSV"
        subtitle="Download a CSV file from your bank or card website, then add it here."
      />
      {accounts.length === 0 ? <NoAccounts /> : <ImportForm accounts={accounts} />}
    </>
  );
}
