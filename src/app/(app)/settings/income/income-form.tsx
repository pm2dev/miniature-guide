import type { incomeSources } from "@/db/schema";
import { centsToInput } from "@/lib/money";
import { FREQUENCY_LABELS } from "@/lib/schedule";
import { ActionForm, SubmitButton, type FormAction } from "@/components/client";
import { Card, Checkbox, Field, Input, MoneyInput, Select } from "@/components/ui";

export function IncomeForm({
  action,
  source,
  today,
}: {
  action: FormAction;
  source?: typeof incomeSources.$inferSelect;
  today: string;
}) {
  return (
    <Card className="p-4 sm:p-5">
      <ActionForm action={action} className="space-y-4">
        <Field label="Name">
          <Input name="name" defaultValue={source?.name} placeholder="My paycheck" maxLength={80} required />
        </Field>
        <Field label="Take-home pay" hint="What lands in your account after taxes.">
          <MoneyInput name="amount" defaultValue={source ? centsToInput(source.amountCents) : undefined} required />
        </Field>
        <Field label="How often">
          <Select name="frequency" defaultValue={source?.frequency ?? "biweekly"}>
            {(["weekly", "biweekly", "semimonthly", "monthly"] as const).map((f) => (
              <option key={f} value={f}>
                {FREQUENCY_LABELS[f]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={source ? "A payday on this schedule" : "Next payday"}>
          <Input name="anchorDate" type="date" defaultValue={source?.anchorDate ?? today} required />
        </Field>
        <Field
          label="Second payday of the month (only for twice a month)"
          hint="The day of the month, 1 to 31. Use 31 for the last day. Leave blank to use 15 days apart."
        >
          <Input name="secondDay" type="number" inputMode="numeric" min={1} max={31} defaultValue={source?.secondDay ?? ""} />
        </Field>
        {source ? (
          <Checkbox name="active" defaultChecked={source.active} label="Active (untick to pause this paycheck)" />
        ) : null}
        <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
          {source ? "Save changes" : "Add paycheck"}
        </SubmitButton>
      </ActionForm>
    </Card>
  );
}
