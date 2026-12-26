import Link from "next/link";
import { eq, gte, ilike, isNull, lte, type SQL } from "drizzle-orm";
import { transactions } from "@/db/schema";
import { isRealDate } from "@/lib/csv";
import { requireContext } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { TransactionRow } from "@/components/transaction-row";
import {
  Button,
  Card,
  EmptyState,
  Input,
  LinkButton,
  PageHeader,
  Select,
} from "@/components/ui";
import { CategoryOptions } from "./category-options";
import { getChoices } from "./data";
import { isUUID } from "./ids";
import { NoAccounts } from "./no-accounts";
import { listTransactions } from "./rows";

export const metadata = { title: "Transactions" };

const PAGE_SIZE = 50;

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireContext();
  const params = await searchParams;
  const one = (name: string) => {
    const v = params[name];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const account = isUUID(one("account")) ? one("account") : "";
  const category = one("category") === "none" || isUUID(one("category")) ? one("category") : "";
  const q = one("q").trim().slice(0, 100);
  const page = Math.min(10_000, Math.max(1, Math.floor(Number(one("page"))) || 1));
  const from = isRealDate(one("from")) ? one("from") : "";
  const to = isRealDate(one("to")) ? one("to") : "";
  const filtered = Boolean(account || category || q || from || to);

  const conditions: SQL[] = [];
  if (from) conditions.push(gte(transactions.date, from));
  if (to) conditions.push(lte(transactions.date, to));
  if (account) conditions.push(eq(transactions.accountId, account));
  if (category === "none") conditions.push(isNull(transactions.categoryId), isNull(transactions.transferId));
  else if (category) conditions.push(eq(transactions.categoryId, category));
  if (q) conditions.push(ilike(transactions.payee, `%${q.replace(/[\\%_]/g, "\\$&")}%`));

  const [choices, found] = await Promise.all([
    getChoices(ctx.householdId),
    // One extra row tells us whether there is an older page.
    listTransactions(ctx.householdId, conditions, PAGE_SIZE + 1, (page - 1) * PAGE_SIZE),
  ]);
  const rows = found.slice(0, PAGE_SIZE);
  const hasOlder = found.length > PAGE_SIZE;
  const days = [...new Set(rows.map((t) => t.date))].map((date) => ({ date, items: rows.filter((t) => t.date === date) }));
  const day = (d: string) => formatDate(d, { year: d.slice(0, 4) !== ctx.today.slice(0, 4) });

  const pageHref = (n: number) => {
    const search = new URLSearchParams();
    if (account) search.set("account", account);
    if (category) search.set("category", category);
    if (q) search.set("q", q);
    if (from) search.set("from", from);
    if (to) search.set("to", to);
    if (n > 1) search.set("page", String(n));
    const text = search.toString();
    return text ? `/transactions?${text}` : "/transactions";
  };

  if (choices.accounts.length === 0) {
    return (
      <>
        <PageHeader title="Transactions" />
        <NoAccounts />
      </>
    );
  }

  return (
    <>
      <PageHeader
        wide
        title="Transactions"
        action={
          <>
            <LinkButton href="/transactions/import" variant="secondary">
              Upload CSV
            </LinkButton>
            <LinkButton href="/transactions/new">Add</LinkButton>
          </>
        }
      />

      <form
        key={`${account}|${category}|${q}|${from}|${to}`}
        action="/transactions"
        method="get"
        className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[1.5fr_1fr_1fr_auto]"
      >
        {/* Dates come from links on Cash flow; keep them when the other filters change. */}
        {from ? <input type="hidden" name="from" value={from} /> : null}
        {to ? <input type="hidden" name="to" value={to} /> : null}
        <Input
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search payee"
          aria-label="Search payee"
          className="col-span-2 sm:col-span-1"
        />
        <Select name="account" defaultValue={account} aria-label="Account">
          <option value="">All accounts</option>
          {choices.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <Select name="category" defaultValue={category} aria-label="Category">
          <option value="">All categories</option>
          <option value="none">Uncategorised</option>
          <CategoryOptions categories={choices.categories} />
        </Select>
        <Button type="submit" variant="secondary" className="col-span-2 sm:col-span-1">
          Filter
        </Button>
      </form>
      {filtered ? (
        <p className="mb-3 flex min-h-11 flex-wrap items-center gap-x-3 text-sm text-slate-600">
          {from || to ? (
            <span>
              {from && to ? `${day(from)} to ${day(to)}` : from ? `Since ${day(from)}` : `Through ${day(to)}`}
            </span>
          ) : null}
          <Link href="/transactions" className="inline-flex min-h-11 items-center font-medium text-brand-700">
            Clear filters
          </Link>
        </p>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState title={filtered || page > 1 ? "Nothing found" : "No transactions yet"}>
          {filtered || page > 1
            ? "No transactions match. Try clearing the filters."
            : "Add one by hand, or upload a CSV file from your bank."}
        </EmptyState>
      ) : (
        <Card className="overflow-hidden">
          {days.map(({ date, items }) => (
            <section key={date}>
              <h2 className="border-y border-slate-100 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-600 sm:px-5">
                {day(date)}
              </h2>
              <ul className="divide-y divide-slate-100">
                {items.map((t) => (
                  <TransactionRow key={t.id} t={t} detail={t.accountName} />
                ))}
              </ul>
            </section>
          ))}
        </Card>
      )}

      {page > 1 || hasOlder ? (
        <nav className="mt-4 flex justify-between gap-3">
          {page > 1 ? (
            <LinkButton href={pageHref(page - 1)} variant="secondary">
              ‹ Newer
            </LinkButton>
          ) : (
            <span />
          )}
          {hasOlder ? (
            <LinkButton href={pageHref(page + 1)} variant="secondary">
              Older ›
            </LinkButton>
          ) : null}
        </nav>
      ) : null}
    </>
  );
}
