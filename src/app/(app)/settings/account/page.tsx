import { requireContext } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/client";
import { Card, Field, Input, PageHeader } from "@/components/ui";
import { BACK_TO_SETTINGS } from "../shared";
import { changePassword, updateName } from "./actions";

export const metadata = { title: "Your account" };

export default async function AccountPage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader back={BACK_TO_SETTINGS} title="Your account" subtitle={`You sign in with ${ctx.user.email}.`} />
      <Card className="mb-5 p-4 sm:p-5">
        <ActionForm action={updateName} className="space-y-4">
          <Field label="Your name">
            <Input name="name" defaultValue={ctx.user.name} autoComplete="name" maxLength={80} required />
          </Field>
          <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
            Save name
          </SubmitButton>
        </ActionForm>
      </Card>
      <Card className="p-4 sm:p-5">
        <h2 className="mb-4 text-base font-semibold text-slate-900">Change password</h2>
        <ActionForm action={changePassword} className="space-y-4" resetOnSuccess>
          <Field label="Current password">
            <Input name="currentPassword" type="password" autoComplete="current-password" required />
          </Field>
          <Field label="New password" hint="At least 8 characters. Changing it signs out your other devices.">
            <Input name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <SubmitButton className="w-full sm:w-auto" pendingText="Saving…">
            Change password
          </SubmitButton>
        </ActionForm>
      </Card>
    </>
  );
}
