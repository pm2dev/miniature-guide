import { logout } from "@/app/(auth)/actions";
import { requireContext } from "@/lib/auth";
import { Button, Card, PageHeader, Rows } from "@/components/ui";
import { LinkRow } from "./shared";

export const metadata = { title: "Settings" };

const LINKS = [
  { href: "/guide", title: "Get started guide", text: "How to set up and use Payday." },
  { href: "/settings/income", title: "Paychecks", text: "When you get paid and how much lands each time." },
  { href: "/accounts", title: "Accounts", text: "Checking, savings, cash, cards and loans, with their balances." },
  { href: "/debt", title: "Debt payoff", text: "What you owe, when it will be gone, and how to get there faster." },
  { href: "/settings/categories", title: "Spending categories", text: "The jobs you can give dollars besides bills." },
  { href: "/settings/household", title: "Household and sharing", text: "Name, timezone and who can see this budget." },
  { href: "/settings/account", title: "Your account", text: "Change your name or password." },
];

const ADMIN_LINK = { href: "/admin", title: "Admin", text: "Invite people to Payday with a code." };

export default async function SettingsPage() {
  const ctx = await requireContext();
  return (
    <>
      <PageHeader title="Settings" />
      <Card className="overflow-hidden">
        <Rows>
          {(ctx.isAdmin ? [...LINKS, ADMIN_LINK] : LINKS).map((l) => (
            <LinkRow key={l.href} href={l.href}>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-slate-900">{l.title}</span>
                <span className="block text-sm text-slate-500">{l.text}</span>
              </span>
            </LinkRow>
          ))}
        </Rows>
      </Card>
      <Card className="mt-5 p-4 sm:p-5">
        <p className="text-[15px] break-words text-slate-600">
          You are signed in as <span className="font-semibold text-slate-900">{ctx.user.name}</span> ({ctx.user.email}).
        </p>
        <form action={logout} className="mt-3">
          <Button variant="secondary">Sign out</Button>
        </form>
      </Card>
    </>
  );
}
