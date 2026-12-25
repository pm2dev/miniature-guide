import Link from "next/link";
import { and, desc, eq, ilike, isNull, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { accounts, categories, transactions } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LinkButton,
  Money,
  PageHeader,
  Rows,
  Select,
} from "@/components/ui";
import { CategoryOptions } from "./category-options";
import { getChoices } from "./data";
import { isUUID } from "./ids";
import { NoAccounts } from "./no-accounts";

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
  const filtered = Boolean(account || category || q);

  const conditions: (SQL | undefined)[] = [eq(transactions.householdId, ctx.householdId)];
  if (account) conditions.push(eq(transactions.accountId, account));
  if (category === "none") conditions.push(isNull(transactions.categoryId), isNull(transactions.transferId));
  else if (category) conditions.push(eq(transactions.categoryId, category));
  if (q) conditions.push(ilike(transactions.payee, `%${q.replace(/[\\%_]/g, "\\$&")}%`));

  const [choices, found] = await Promise.all([
    getChoices(ctx.householdId),
    db
      .select({
        id: transactions.id,
        date: transactions.date,
        payee: transactions.payee,
        amountCents: transactions.amountCents,
        transferId: transactions.transferId,
        accountName: accounts.name,
        categoryName: categories.name,
      })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(and(...conditions))
      .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
      // One extra row tells us whether there is an older page.
      .limit(PAGE_SIZE + 1)
      .offset((page - 1) * PAGE_SIZE),
  ]);
  const rows = found.slice(0, PAGE_SIZE);
  const hasOlder = found.length > PAGE_SIZE;

  const pageHref = (n: number) => {
    const search = new URLSearchParams();
    if (account) search.set("account", account);
    if (category) search.set("category", category);
    if (q) search.set("q", q);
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
        key={`${account}|${category}|${q}`}
        action="/transactions"
        method="get"
        className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]"
      >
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
        <Link href="/transactions" className="mb-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
          Clear filters
        </Link>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState title={filtered || page > 1 ? "Nothing found" : "No transactions yet"}>
          {filtered || page > 1
            ? "No transactions match. Try clearing the filters."
            : "Add one by hand, or upload a CSV file from your bank."}
        </EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <Rows>
            {rows.map((t) => (
              <li key={t.id}>
                <Link
                  href={`/transactions/${t.id}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-slate-50 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900">{t.payee}</p>
                    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-slate-500">
                      <span>{formatDate(t.date, { weekday: false, year: t.date.slice(0, 4) !== ctx.today.slice(0, 4) })}</span>
                      <span aria-hidden>·</span>
                      {t.categoryName ? (
                        <span>{t.categoryName}</span>
                      ) : t.transferId ? (
                        <Badge>Transfer</Badge>
                      ) : (
                        <Badge tone="amber">Uncategorised</Badge>
                      )}
                      <span aria-hidden>·</span>
                      <span className="truncate">{t.accountName}</span>
                    </p>
                  </div>
                  <Money cents={t.amountCents} signed className="shrink-0 font-semibold" />
                </Link>
              </li>
            ))}
          </Rows>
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
