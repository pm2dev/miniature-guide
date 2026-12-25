import { requireContext } from "@/lib/auth";
import { isDebtType } from "@/lib/account-types";
import { getAccounts } from "@/lib/accounts";
import { ActionForm, SubmitButton } from "@/components/client";
import { Card, EmptyState, Field, Input, LinkButton, MoneyInput, PageHeader, Select } from "@/components/ui";
import { CategoryOptions } from "../../transactions/category-options";
import { getChoices } from "../../transactions/data";
import { createTransfer } from "../actions";

export const metadata = { title: "Move money" };

export default async function TransferPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[] }>;
}) {
  const ctx = await requireContext();
  const params = await searchParams;
  const [all, choices] = await Promise.all([getAccounts(ctx.householdId), getChoices(ctx.householdId)]);
  const open = all.filter((a) => !a.archived);
  const to = open.find((a) => a.id === params.to);
  const from = open.find((a) => a.id === params.from);
  const debt = to && isDebtType(to.type) ? to : undefined;
  // You can't pay from a loan.
  const sources = open.filter((a) => a.type !== "loan" && a.id !== debt?.id);
  const back = to ?? from;

  const header = (
    <PageHeader
      back={back ? { href: `/accounts/${back.id}`, label: back.name } : { href: "/accounts", label: "Accounts" }}
      title={debt ? "Record a payment" : "Move money"}
      subtitle={debt ? `Lowers what you owe on ${debt.name}.` : "Between two of your accounts. It does not count as spending."}
    />
  );
  if (!debt && open.length < 2) {
    return (
      <>
        {header}
        <EmptyState title="You need two accounts" action={<LinkButton href="/accounts/new">Add account</LinkButton>}>
          Add another account to move money between them.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      {header}
      <Card className="p-4 sm:p-5">
        <ActionForm action={createTransfer} className="space-y-4">
          <Field label="Amount">
            <MoneyInput name="amount" required />
          </Field>
          <Field
            label="From"
            hint={
              debt
                ? "If you upload this account's transactions from your bank, choose “Do not record”. The payment will come in with the file."
                : undefined
            }
          >
            <Select name="fromId" defaultValue={from?.id ?? ""} required={!debt}>
              <option value="" disabled={!debt}>
                {debt ? "Do not record where it came from" : "Choose an account"}
              </option>
              {sources.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </Select>
          </Field>
          {debt ? (
            <input type="hidden" name="toId" value={debt.id} />
          ) : (
            <Field label="To">
              <Select name="toId" defaultValue={to?.id ?? ""} required>
                <option value="" disabled>
                  Choose an account
                </option>
                {open.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Date">
            <Input name="date" type="date" defaultValue={ctx.today} required />
          </Field>
          <Field
            label="Take it from a spending category (optional)"
            hint="Use this if you set the money aside on a payday, for example under Extra debt payment."
          >
            <Select name="categoryId" defaultValue="">
              <option value="">No category</option>
              <CategoryOptions categories={choices.categories.filter((c) => !c.archived)} />
            </Select>
          </Field>
          <Field label="Memo (optional)">
            <Input name="memo" maxLength={500} />
          </Field>
          <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
            {debt ? "Record payment" : "Move money"}
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
