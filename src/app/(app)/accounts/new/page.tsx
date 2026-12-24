import { ACCOUNT_TYPES } from "@/db/schema";
import { isDebtType } from "@/lib/account-types";
import { requireContext } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { AccountForm } from "../account-form";
import { createAccount } from "../actions";

export const metadata = { title: "Add account" };

export default async function NewAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string | string[] }>;
}) {
  await requireContext();
  const param = (await searchParams).type;
  const type = ACCOUNT_TYPES.find((t) => t === param);
  const debt = type && isDebtType(type);
  return (
    <>
      <PageHeader
        back={debt ? { href: "/debt", label: "Debt payoff" } : { href: "/accounts", label: "Accounts" }}
        title={debt ? "Add a debt" : "Add account"}
      />
      <AccountForm action={createAccount} defaultType={type} />
    </>
  );
}
