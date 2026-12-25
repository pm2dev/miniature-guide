import Link from "next/link";
import { isDebtType } from "@/lib/account-types";
import { getAccounts } from "@/lib/accounts";
import { Card, CardHeader, LinkButton, Money } from "./ui";

/** Home page card: what the household has and owes, linking to accounts and debt payoff. */
export async function AccountsSummary({ householdId }: { householdId: string }) {
  const open = (await getAccounts(householdId)).filter((a) => !a.archived);
  const have = open.filter((a) => !isDebtType(a.type));
  const owe = open.filter((a) => isDebtType(a.type));
  const tiles = [
    { label: "You have", cents: have.reduce((n, a) => n + a.balanceCents, 0), href: "/accounts", link: "See accounts" },
    { label: "You owe", cents: owe.reduce((n, a) => n - a.balanceCents, 0), href: "/debt", link: "Debt payoff" },
  ];
  return (
    <Card className="mt-5 overflow-hidden">
      <CardHeader
        title="Accounts and debt"
        subtitle={open.length ? undefined : "Add your accounts, cards and loans to track balances and pay down debt."}
        action={
          open.length ? undefined : (
            <LinkButton href="/accounts/new" variant="secondary" size="sm">
              Add
            </LinkButton>
          )
        }
      />
      {open.length ? (
        <div className="mt-2 grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
          {tiles.map((t) => (
            <Link key={t.href} href={t.href} className="block px-4 py-3 hover:bg-slate-50 sm:px-5">
              <span className="block text-sm font-medium text-slate-500">{t.label}</span>
              <Money cents={t.cents} className="block text-xl font-bold text-slate-900" />
              <span className="mt-1 block text-sm font-medium text-brand-700">{t.link} ›</span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="h-4" />
      )}
    </Card>
  );
}
