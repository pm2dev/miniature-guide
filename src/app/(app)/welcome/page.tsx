import Link from "next/link";
import { requireContext } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/client";
import { Card, Field, Input, MoneyInput, Select } from "@/components/ui";
import { createFirstPaycheck } from "../paydays/actions";

export const metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const ctx = await requireContext();
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome, {ctx.user.name.split(" ")[0]}</h1>
      <p className="mt-2 text-[15px] text-slate-600">
        Payday plans your money one paycheck at a time. Tell it when you get paid, add your bills, and each payday
        you will see what is due and what is left before you pay anything.
      </p>
      <Link href="/guide" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        See how Payday works ›
      </Link>
      <Card className="mt-3 p-5">
        <h2 className="mb-4 text-lg font-semibold text-slate-900">When do you get paid?</h2>
        <ActionForm action={createFirstPaycheck} className="space-y-4">
          <Field label="Name this paycheck">
            <Input name="name" defaultValue={`${ctx.user.name.split(" ")[0]}'s paycheck`} maxLength={80} />
          </Field>
          <Field label="Take-home pay" hint="What lands in your account after taxes. You can adjust any single payday later.">
            <MoneyInput name="amount" required />
          </Field>
          <Field label="How often">
            <Select name="frequency" defaultValue="biweekly">
              <option value="weekly">Every week</option>
              <option value="biweekly">Every 2 weeks</option>
              <option value="semimonthly">Twice a month</option>
              <option value="monthly">Once a month</option>
            </Select>
          </Field>
          <Field label="Next payday">
            <Input name="anchorDate" type="date" defaultValue={ctx.today} required />
          </Field>
          <Field
            label="Second payday of the month (only for twice a month)"
            hint="The day of the month, 1 to 31. Use 31 for the last day. Leave blank to use 15 days after the first."
          >
            <Input name="secondDay" type="number" inputMode="numeric" min={1} max={31} />
          </Field>
          <SubmitButton className="w-full" pendingText="Saving…">
            Continue
          </SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
