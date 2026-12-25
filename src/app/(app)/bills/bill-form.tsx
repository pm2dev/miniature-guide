import { ActionForm, SubmitButton, type FormAction } from "@/components/client";
import { Card, Checkbox, Field, Input, MoneyInput, Select, Textarea } from "@/components/ui";
import { FREQUENCIES, type bills } from "@/db/schema";
import type { ISODate } from "@/lib/dates";
import { centsToInput } from "@/lib/money";
import { FREQUENCY_LABELS } from "@/lib/schedule";
import { KeepValues } from "./keep-values";

/** The fields shared by "add" and "edit". Pass `bill` when editing. */
export function BillForm({
  action,
  bill,
  defaultKind = "bill",
  defaultDebt,
  today,
  accounts,
  debts,
  submitLabel,
}: {
  action: FormAction;
  bill?: typeof bills.$inferSelect;
  defaultKind?: "bill" | "subscription";
  /** When adding the payment for a debt: fills in the name, amount and link. */
  defaultDebt?: { id: string; name: string; monthlyPaymentCents: number | null };
  today: ISODate;
  accounts: { id: string; name: string }[];
  debts: { id: string; name: string }[];
  submitLabel: string;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <KeepValues>
        <ActionForm action={action} className="space-y-4">
          <Field label="Name">
            <Input name="name" defaultValue={bill?.name ?? (defaultDebt ? `${defaultDebt.name} payment` : undefined)} placeholder="Rent, Netflix, car insurance" maxLength={80} required />
          </Field>
          <Field label="Type">
            <Select name="kind" defaultValue={bill?.kind ?? defaultKind}>
              <option value="bill">Bill</option>
              <option value="subscription">Subscription</option>
            </Select>
          </Field>
          <Field label="Amount" hint="If it changes from month to month, enter a typical amount.">
            <MoneyInput
              name="amount"
              defaultValue={
                bill
                  ? centsToInput(bill.amountCents)
                  : defaultDebt?.monthlyPaymentCents
                    ? centsToInput(defaultDebt.monthlyPaymentCents)
                    : undefined
              }
              required
            />
          </Field>
          <Field label="How often">
            <Select name="frequency" defaultValue={bill?.frequency ?? "monthly"}>
              {FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {FREQUENCY_LABELS[f]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="First or next due date">
            <Input name="anchorDate" type="date" defaultValue={bill?.anchorDate ?? today} required />
          </Field>
          <Field
            label="Second day of the month (only for twice a month)"
            hint="A day from 1 to 31. Use 31 for the last day. Leave it blank to use 15 days apart."
          >
            <Input
              name="secondDay"
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              defaultValue={bill?.secondDay ?? ""}
            />
          </Field>
          <Checkbox name="autopay" label="This is paid automatically (autopay)" defaultChecked={bill?.autopay} />
          {accounts.length ? (
            <Field label="Paid from (optional)">
              <Select name="accountId" defaultValue={bill?.accountId ?? ""}>
                <option value="">No account chosen</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {debts.length ? (
            <Field
              label="Pays down a debt (optional)"
              hint="Marking this bill paid lowers what you owe. Leave it off for a card whose transactions you upload, since its payments come in with the file."
            >
              <Select name="debtAccountId" defaultValue={bill?.debtAccountId ?? defaultDebt?.id ?? ""}>
                <option value="">Not a debt payment</option>
                {debts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Website (optional)" hint="Where you pay or cancel it.">
            <Input
              name="url"
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              defaultValue={bill?.url ?? ""}
              placeholder="netflix.com"
              maxLength={500}
            />
          </Field>
          <Field label="Notes (optional)">
            <Textarea name="notes" rows={3} defaultValue={bill?.notes ?? ""} maxLength={2000} />
          </Field>
          <Field label="End date (optional)" hint="Nothing will be due after this date.">
            <Input name="endDate" type="date" defaultValue={bill?.endDate ?? ""} />
          </Field>
          <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
            {submitLabel}
          </SubmitButton>
        </ActionForm>
      </KeepValues>
    </Card>
  );
}
