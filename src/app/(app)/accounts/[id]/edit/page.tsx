import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { ConfirmSubmit } from "@/components/client";
import { Button, Card, PageHeader } from "@/components/ui";
import { UUID_RE } from "../../../settings/shared";
import { AccountForm } from "../../account-form";
import { deleteAccount, setAccountArchived, updateAccount } from "../../actions";

export const metadata = { title: "Edit account" };

export default async function EditAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireContext();
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [account] = await db
    .select()
    .from(accounts)
    .where(and(eq(accounts.id, id), eq(accounts.householdId, ctx.householdId)));
  if (!account) notFound();

  return (
    <>
      <PageHeader back={{ href: `/accounts/${account.id}`, label: account.name }} title="Edit account" />
      <AccountForm action={updateAccount.bind(null, account.id)} account={account} />
      <Card className="mt-5 p-4 sm:p-5">
        <p className="mb-3 text-sm text-slate-600">
          {account.archived
            ? "This account is archived. Bring it back to count it in your total again."
            : "Archiving hides an account you no longer use and keeps its transactions."}
        </p>
        <form action={setAccountArchived.bind(null, account.id, !account.archived)}>
          <Button variant="secondary">{account.archived ? "Unarchive account" : "Archive account"}</Button>
        </form>
        <p className="mt-5 mb-3 text-sm text-slate-600">
          Deleting this account also removes all of its transactions. This cannot be undone.
        </p>
        <form action={deleteAccount.bind(null, account.id)}>
          <ConfirmSubmit confirmText="Tap again to delete">Delete account</ConfirmSubmit>
        </form>
      </Card>
    </>
  );
}
