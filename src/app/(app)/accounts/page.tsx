import { requireContext } from "@/lib/auth";
import { ACCOUNT_TYPE_LABELS, isDebtType } from "@/lib/account-types";
import { getAccounts, type AccountWithBalance } from "@/lib/accounts";
import { Card, CardHeader, EmptyState, LinkButton, Money, PageHeader, Rows } from "@/components/ui";
import { LinkRow } from "../settings/shared";

export const metadata = { title: "Accounts" };

function AccountList({ items }: { items: AccountWithBalance[] }) {
  return (
    <Rows className="mt-2">
      {items.map((a) => {
        const debt = isDebtType(a.type);
        const shown = debt ? 0 - a.balanceCents : a.balanceCents;
        return (
          <LinkRow key={a.id} href={`/accounts/${a.id}`}>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-slate-900">{a.name}</span>
              <span className="block text-sm text-slate-500">{ACCOUNT_TYPE_LABELS[a.type]}</span>
            </span>
            <Money
              cents={shown}
              className={!debt && shown < 0 ? "font-semibold text-red-600" : "font-semibold text-slate-900"}
            />
          </LinkRow>
        );
      })}
    </Rows>
  );
}

export default async function AccountsPage() {
  const ctx = await requireContext();
  const rows = await getAccounts(ctx.householdId);
  const open = rows.filter((a) => !a.archived);
  const have = open.filter((a) => !isDebtType(a.type));
  const owe = open.filter((a) => isDebtType(a.type));
  const archived = rows.filter((a) => a.archived);
  const haveCents = have.reduce((n, a) => n + a.balanceCents, 0);
  const oweCents = owe.reduce((n, a) => n - a.balanceCents, 0);
  const add = <LinkButton href="/accounts/new">Add account</LinkButton>;

  if (rows.length === 0) {
    return (
      <>
        <PageHeader title="Accounts" />
        <EmptyState title="No accounts yet" action={add}>
          Add each place your money lives, and each card or loan you owe on. You will see what you have, what you owe
          and when your debts will be gone.
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Accounts"
        action={
          <>
            {open.length > 1 ? (
              <LinkButton href="/accounts/transfer" variant="secondary">
                Move money
              </LinkButton>
            ) : null}
            {add}
          </>
        }
      />
      <Card className="mb-5">
        <dl className="grid grid-cols-3 divide-x divide-slate-100 text-center">
          {[
            ["You have", haveCents],
            ["You owe", oweCents],
            ["Net", haveCents - oweCents],
          ].map(([label, cents]) => (
            <div key={label} className="px-1 py-3">
              <dt className="text-xs font-medium text-slate-500">{label}</dt>
              <dd className="mt-0.5 text-[15px] font-bold text-slate-900 sm:text-xl">
                <Money cents={cents as number} className={label === "Net" && Number(cents) < 0 ? "text-red-600" : ""} />
              </dd>
            </div>
          ))}
        </dl>
      </Card>
      {have.length ? (
        <Card className="overflow-hidden">
          <CardHeader title="What you have" />
          <AccountList items={have} />
        </Card>
      ) : null}
      {owe.length ? (
        <Card className="mt-5 overflow-hidden">
          <CardHeader
            title="What you owe"
            action={
              <LinkButton href="/debt" variant="secondary" size="sm">
                Payoff plan
              </LinkButton>
            }
          />
          <AccountList items={owe} />
        </Card>
      ) : null}
      {archived.length ? (
        <Card className="mt-5 overflow-hidden">
          <CardHeader title="Archived" subtitle="These are not counted in the totals." />
          <AccountList items={archived} />
        </Card>
      ) : null}
    </>
  );
}
