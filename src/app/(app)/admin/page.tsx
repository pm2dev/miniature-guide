import { desc } from "drizzle-orm";
import { db } from "@/db";
import { signupCodes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { requestOrigin } from "@/lib/origin";
import { formatCode, MAX_CODE_USES } from "@/lib/signup-code";
import { ActionForm, ConfirmSubmit, SubmitButton } from "@/components/client";
import { Badge, Card, CardHeader, Field, Input, PageHeader } from "@/components/ui";
import { createSignupCode, setSignupCodeActive } from "./actions";

export const metadata = { title: "Admin" };

export default async function AdminPage() {
  await requireAdmin();
  const [codes, origin] = await Promise.all([
    db.select().from(signupCodes).orderBy(desc(signupCodes.createdAt)),
    requestOrigin(),
  ]);
  const sharedCode = Boolean(process.env.SIGNUP_CODE?.trim());

  return (
    <>
      <PageHeader title="Admin" subtitle="Invite people to Payday. Only admins can see this screen." />

      <Card className="mb-5 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-slate-900">New invite code</h2>
        <p className="mt-1 mb-4 text-sm text-slate-600">
          Each person who signs up with it gets their own separate budget. To share your budget with a partner, use
          Household and sharing in Settings.
        </p>
        <ActionForm action={createSignupCode} className="space-y-4">
          <Field label="How many people can use it" hint="The code stops working after this many sign-ups.">
            <Input name="maxUses" type="number" inputMode="numeric" min={1} max={MAX_CODE_USES} defaultValue={1} required />
          </Field>
          <Field label="Who it is for (optional)" hint="Only admins see this.">
            <Input name="label" maxLength={80} placeholder="Family" />
          </Field>
          <SubmitButton className="w-full sm:w-auto" pendingText="Creating…">
            Create invite code
          </SubmitButton>
        </ActionForm>
      </Card>

      {sharedCode ? (
        <p className="mb-5 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
          The older shared code still works with no limit. To retire it, remove SIGNUP_CODE from the server settings.
        </p>
      ) : null}

      <Card className="overflow-hidden pb-1">
        <CardHeader title="Invite codes" subtitle={codes.length ? undefined : "None yet. Create one above."} />
        <ul className="mt-3 divide-y divide-slate-100">
          {codes.map((c) => {
            const usedUp = c.usedCount >= c.maxUses;
            const works = c.active && !usedUp;
            return (
              <li key={c.id} className="space-y-3 px-4 py-4 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-lg font-semibold text-slate-900">{formatCode(c.code)}</span>
                  <Badge tone={works ? "green" : "neutral"}>{usedUp ? "Used up" : c.active ? "Active" : "Off"}</Badge>
                  <span className="ml-auto text-sm text-slate-600">
                    {c.usedCount} of {c.maxUses} used
                  </span>
                </div>
                {c.label ? <p className="text-sm break-words text-slate-600">{c.label}</p> : null}
                {works ? (
                  <Field label="Sign-up link" hint="Press and hold to copy it. The code is already filled in.">
                    <Input readOnly value={`${origin}/signup?code=${formatCode(c.code)}`} />
                  </Field>
                ) : null}
                {usedUp ? null : (
                  <form action={setSignupCodeActive.bind(null, c.id, !c.active)}>
                    {c.active ? (
                      <ConfirmSubmit confirmText="Tap again to turn off">Turn off</ConfirmSubmit>
                    ) : (
                      <SubmitButton variant="secondary">Turn on</SubmitButton>
                    )}
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </>
  );
}
