import Link from "next/link";
import { redirect } from "next/navigation";
import { getContext } from "@/lib/auth";
import { ActionForm, SubmitButton } from "@/components/client";
import { Card, Field, Input } from "@/components/ui";
import { login } from "../actions";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getContext()) redirect("/");
  return (
    <Card className="p-5">
      <h1 className="mb-4 text-xl font-bold text-slate-900">Sign in</h1>
      <ActionForm action={login} className="space-y-4">
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Password">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <SubmitButton className="w-full" pendingText="Signing in…">
          Sign in
        </SubmitButton>
      </ActionForm>
      <p className="mt-5 text-center text-[15px] text-slate-600">
        New here?{" "}
        <Link href="/signup" className="font-semibold text-brand-700">
          Create an account
        </Link>
      </p>
    </Card>
  );
}
