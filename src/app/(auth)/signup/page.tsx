import Link from "next/link";
import { redirect } from "next/navigation";
import { adminEmails, getContext } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/client";
import { Card, Field, Input } from "@/components/ui";
import { signup } from "../actions";
import { TimezoneField } from "./timezone";

export const metadata = { title: "Create account" };

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string; code?: string | string[] }>;
}) {
  if (await getContext()) redirect("/");
  const { invite, code } = await searchParams;
  const needsCode = (Boolean(process.env.SIGNUP_CODE?.trim()) || adminEmails().length > 0) && !invite;
  return (
    <Card className="p-5">
      <h1 className="mb-1 text-xl font-bold text-slate-900">
        {invite ? "Join the budget" : "Create your account"}
      </h1>
      {invite ? (
        <p className="mb-4 text-[15px] text-slate-600">You were invited to share a household budget.</p>
      ) : (
        <div className="mb-4" />
      )}
      <ActionForm action={signup} className="space-y-4">
        {invite ? <input type="hidden" name="invite" value={invite} /> : null}
        <TimezoneField />
        <Field label="Your name">
          <Input name="name" autoComplete="name" required />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
        </Field>
        {needsCode ? (
          <Field label="Invite code" hint="From the person who shared the app with you.">
            <Input name="code" defaultValue={typeof code === "string" ? code.slice(0, 40) : undefined} autoComplete="off" required />
          </Field>
        ) : null}
        <SubmitButton className="w-full" pendingText="Creating account…">
          Create account
        </SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-[15px] text-slate-600">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand-700">
          Sign in
        </Link>
      </p>
    </Card>
  );
}
