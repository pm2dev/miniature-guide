"use client";

import { useState } from "react";
import type { goals } from "@/db/schema";
import { centsToInput } from "@/lib/money";
import { ActionForm, SubmitButton, type FormAction } from "@/components/client";
import { Card, Field, Input, MoneyInput, Select } from "@/components/ui";

interface Choice {
  id: string;
  name: string;
}

export function GoalForm({
  action,
  goal,
  accounts,
  categories,
}: {
  action: FormAction;
  goal?: typeof goals.$inferSelect;
  accounts: Choice[];
  categories: Choice[];
}) {
  const [source, setSource] = useState(
    goal?.accountId ? `account:${goal.accountId}` : goal?.categoryId ? `category:${goal.categoryId}` : "",
  );
  return (
    <Card className="p-4 sm:p-5">
      <ActionForm action={action} className="space-y-4">
        <div className="grid grid-cols-[1fr_5rem] gap-3">
          <Field label="Name">
            <Input name="name" defaultValue={goal?.name} placeholder="Emergency fund" maxLength={80} required />
          </Field>
          <Field label="Icon">
            <Input name="icon" defaultValue={goal?.icon ?? undefined} placeholder="🎯" maxLength={32} className="text-center" />
          </Field>
        </div>
        <Field label="How much do you want to save?">
          <MoneyInput name="target" defaultValue={goal ? centsToInput(goal.targetCents) : undefined} required />
        </Field>
        <Field label="By when (optional)" hint="With a date, you will see how much to set aside each payday.">
          <Input name="date" type="date" defaultValue={goal?.targetDate ?? undefined} />
        </Field>
        <Field
          label="Where are the savings kept?"
          hint={
            source.startsWith("category:")
              ? "Counts what is available in the category, so money you assign on paydays moves the goal."
              : source.startsWith("account:")
                ? "Counts the account's whole balance. Use a separate account for each goal."
                : "You will update the saved amount here yourself."
          }
        >
          <Select name="source" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="">I will type it in</option>
            {categories.length ? (
              <optgroup label="A budget category">
                {categories.map((c) => (
                  <option key={c.id} value={`category:${c.id}`}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            {accounts.length ? (
              <optgroup label="An account">
                {accounts.map((a) => (
                  <option key={a.id} value={`account:${a.id}`}>
                    {a.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </Select>
        </Field>
        {source ? null : (
          <Field label="Saved so far">
            <MoneyInput name="saved" defaultValue={goal?.savedCents ? centsToInput(goal.savedCents) : undefined} />
          </Field>
        )}
        <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
          {goal ? "Save changes" : "Add goal"}
        </SubmitButton>
      </ActionForm>
    </Card>
  );
}
