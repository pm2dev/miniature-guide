import { requireContext } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AccountForm } from "../account-form";
import { createAccount } from "../actions";

export const metadata = { title: "Add account" };

export default async function NewAccountPage() {
  await requireContext();
  return (
    <>
      <PageHeader back={{ href: "/settings/accounts", label: "Accounts" }} title="Add account" />
      <AccountForm action={createAccount} />
    </>
  );
}
