"use client";

import { startTransition, useActionState } from "react";
import { Button, Field, Input, MoneyInput, Select } from "@/components/ui";
import type { ActionResult, FormAction } from "@/components/client";
import { CategoryOptions, type CategoryChoice } from "./category-options";

export interface TransactionValues {
  date: string;
  payee: string;
  amount: string;
  direction: "in" | "out";
  accountId: string;
  categoryId: string;
  memo: string;
  billOccurrenceId: string;
}

export function TransactionForm({
  action,
  values,
  accounts,
  categories,
  bills,
  submitLabel,
}: {
  action: FormAction;
  values: TransactionValues;
  accounts: { id: string; name: string }[];
  categories: CategoryChoice[];
  /** Bill due dates this can be linked to. Omit to hide the field. */
  bills?: { id: string; label: string }[];
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, undefined);

  return (
    <form
      // Submitting by hand keeps what was typed when the server returns an error;
      // <form action> would reset the fields.
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => formAction(data));
      }}
      className="grid gap-4 sm:grid-cols-2"
    >
      {state?.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 sm:col-span-2">
          {state.error}
        </p>
      ) : null}

      <fieldset className="sm:col-span-2">
        <legend className="sr-only">Money out or in</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["out", "in"] as const).map((d) => (
            <label
              key={d}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl text-[15px] font-semibold text-slate-700 ring-1 ring-slate-300 ring-inset has-checked:bg-brand-600 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600"
            >
              <input type="radio" name="direction" value={d} defaultChecked={values.direction === d} className="sr-only" />
              {d === "out" ? "Money out" : "Money in"}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Amount">
        <MoneyInput name="amount" defaultValue={values.amount} required />
      </Field>
      <Field label="Date">
        <Input name="date" type="date" defaultValue={values.date} required />
      </Field>
      <Field label="Payee" className="sm:col-span-2">
        <Input name="payee" defaultValue={values.payee} placeholder="Corner Market" maxLength={200} required />
      </Field>
      <Field label="Account">
        <Select name="accountId" defaultValue={values.accountId} required>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Category (optional)">
        <Select name="categoryId" defaultValue={values.categoryId}>
          <option value="">Uncategorised</option>
          <CategoryOptions categories={categories} />
        </Select>
      </Field>
      {bills ? (
        <Field
          label="This paid a bill"
          hint="Choosing a bill marks it paid on the date of this transaction."
          className="sm:col-span-2"
        >
          <Select name="billOccurrenceId" defaultValue={values.billOccurrenceId}>
            <option value="">Not a bill</option>
            {bills.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </Select>
        </Field>
      ) : null}
      <Field label="Memo (optional)" className="sm:col-span-2">
        <Input name="memo" defaultValue={values.memo} maxLength={500} />
      </Field>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending} className="w-full sm:w-auto">
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
