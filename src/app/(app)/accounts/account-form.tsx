"use client";

import { useState } from "react";
import type { accounts, AccountType } from "@/db/schema";
import { ACCOUNT_TYPE_LABELS, isDebtType } from "@/lib/account-types";
import { centsToInput } from "@/lib/money";
import { ActionForm, SubmitButton, type FormAction } from "@/components/client";
import { Card, Field, Input, MoneyInput, Select } from "@/components/ui";

const TYPES = Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[];

/** Add or edit an account. The fields follow the type: debts ask what you owe, the rate and the payment. */
export function AccountForm({
  action,
  account,
  defaultType = "checking",
}: {
  action: FormAction;
  account?: typeof accounts.$inferSelect;
  defaultType?: AccountType;
}) {
  const [type, setType] = useState<AccountType>(account?.type ?? defaultType);
  const debt = isDebtType(type);
  const money = (cents: number | null | undefined) => (cents == null ? undefined : centsToInput(cents));
  // A saved account can't switch between money you have and money you owe.
  const types = account ? TYPES.filter((t) => isDebtType(t) === isDebtType(account.type)) : TYPES;

  return (
    <Card className="p-4 sm:p-5">
      <ActionForm action={action} className="space-y-4">
        <Field label="Type">
          <Select name="type" value={type} onChange={(e) => setType(e.target.value as AccountType)}>
            {types.map((t) => (
              <option key={t} value={t}>
                {ACCOUNT_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Name">
          <Input
            name="name"
            defaultValue={account?.name}
            placeholder={type === "loan" ? "Car loan" : type === "credit" ? "Visa" : "Everyday checking"}
            maxLength={80}
            required
          />
        </Field>
        {account ? null : (
          <Field
            label={debt ? "What you owe today" : "Balance today"}
            hint={
              debt
                ? "Use the current balance from your statement or the lender's app. Enter it as a normal number, like 3500.00."
                : "What the account holds right now. Older transactions you upload later will not change it."
            }
          >
            {/* A text keyboard, because the decimal keypad on phones has no minus key. */}
            <MoneyInput name="balance" inputMode="text" />
          </Field>
        )}
        {debt ? (
          <>
            <Field label="Interest rate (APR)" hint="The yearly percentage on your statement. Payoff dates need it to be accurate.">
              <Input
                name="apr"
                inputMode="decimal"
                autoComplete="off"
                placeholder="19.99"
                defaultValue={money(account?.aprBps)}
              />
            </Field>
            <Field
              label="Monthly payment"
              hint="The minimum or regular payment. If you link a bill to this debt, the bill's amount is used instead."
            >
              <MoneyInput name="payment" defaultValue={money(account?.monthlyPaymentCents)} />
            </Field>
            <Field
              label="Original amount (optional)"
              hint="What you first borrowed, or the most you owed. Leave it blank to measure progress from the balance you started with here."
            >
              <MoneyInput name="original" defaultValue={money(account?.originalDebtCents)} />
            </Field>
          </>
        ) : null}
        <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
          {account ? "Save changes" : "Add account"}
        </SubmitButton>
      </ActionForm>
    </Card>
  );
}
