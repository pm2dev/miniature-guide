import type { accounts, AccountType } from "@/db/schema";
import { centsToInput } from "@/lib/money";
import { ActionForm, SubmitButton, type FormAction } from "@/components/client";
import { Card, Field, Input, MoneyInput, Select } from "@/components/ui";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Checking",
  savings: "Savings",
  credit: "Credit card",
  cash: "Cash",
};

export function AccountForm({ action, account }: { action: FormAction; account?: typeof accounts.$inferSelect }) {
  return (
    <Card className="p-4 sm:p-5">
      <ActionForm action={action} className="space-y-4">
        <Field label="Name">
          <Input name="name" defaultValue={account?.name} placeholder="Checking" maxLength={80} required />
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue={account?.type ?? "checking"}>
            {Object.entries(ACCOUNT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Starting balance"
          hint="The balance before the first transaction you add here. For a credit card, enter money you owe as a negative number, like -350.00."
        >
          {/* A text keyboard, because the decimal keypad on phones has no minus key. */}
          <MoneyInput
            name="balance"
            inputMode="text"
            defaultValue={account ? centsToInput(account.startingBalanceCents) : undefined}
          />
        </Field>
        <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
          {account ? "Save changes" : "Add account"}
        </SubmitButton>
      </ActionForm>
    </Card>
  );
}
