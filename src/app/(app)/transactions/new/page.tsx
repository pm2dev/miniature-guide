import { requireContext } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui";
import { createTransaction } from "../actions";
import { getChoices } from "../data";
import { NoAccounts } from "../no-accounts";
import { TransactionForm } from "../transaction-form";

export const metadata = { title: "Add transaction" };

export default async function NewTransactionPage() {
  const ctx = await requireContext();
  const choices = await getChoices(ctx.householdId);
  const accounts = choices.accounts.filter((a) => !a.archived);

  return (
    <>
      <PageHeader back={{ href: "/transactions", label: "Transactions" }} title="Add a transaction" />
      {accounts.length === 0 ? (
        <NoAccounts />
      ) : (
        <Card className="p-4 sm:p-5">
          <TransactionForm
            action={createTransaction}
            accounts={accounts}
            categories={choices.categories.filter((c) => !c.archived)}
            submitLabel="Add transaction"
            values={{
              date: ctx.today,
              payee: "",
              amount: "",
              direction: "out",
              accountId: accounts[0].id,
              categoryId: "",
              memo: "",
              billOccurrenceId: "",
            }}
          />
        </Card>
      )}
    </>
  );
}
