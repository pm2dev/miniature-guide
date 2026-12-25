import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { iconFor } from "@/lib/category-icon";
import { Card, CardHeader, EmptyState, IconTile, LinkButton, Money, PageHeader, Rows } from "@/components/ui";
import { BACK_TO_SETTINGS, LinkRow } from "../shared";

export const metadata = { title: "Spending categories" };

export default async function CategoriesPage() {
  const ctx = await requireContext();
  const rows = await db
    .select()
    .from(categories)
    .where(eq(categories.householdId, ctx.householdId))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
  const open = rows.filter((c) => !c.archived);
  const archived = rows.filter((c) => c.archived);
  const groups = [...new Set(open.map((c) => c.groupName))];
  const add = <LinkButton href="/settings/categories/new">Add category</LinkButton>;

  const list = (items: typeof rows) => (
    <div className="mt-2">
      <Rows>
        {items.map((c) => (
          <LinkRow key={c.id} href={`/settings/categories/${c.id}`}>
            <IconTile icon={iconFor(c.name, c.icon)} />
            <span className="min-w-0 flex-1 truncate font-medium text-slate-900">{c.name}</span>
            {c.defaultPerPaydayCents ? (
              <span className="shrink-0 text-sm text-slate-500">
                <Money cents={c.defaultPerPaydayCents} /> each payday
              </span>
            ) : null}
          </LinkRow>
        ))}
      </Rows>
    </div>
  );

  return (
    <>
      <PageHeader
        back={BACK_TO_SETTINGS}
        title="Spending categories"
        subtitle="The jobs you can give dollars besides bills."
        action={rows.length ? add : undefined}
      />
      {rows.length === 0 ? (
        <EmptyState title="No categories yet" action={add}>
          Add categories like Groceries or Emergency fund, then give them money on each payday.
        </EmptyState>
      ) : null}
      <div className="space-y-5">
        {groups.map((g) => (
          <Card key={g} className="overflow-hidden">
            <CardHeader title={g} />
            {list(open.filter((c) => c.groupName === g))}
          </Card>
        ))}
        {archived.length ? (
          <Card className="overflow-hidden">
            <CardHeader title="Archived" subtitle="These do not show up when you plan a payday." />
            {list(archived)}
          </Card>
        ) : null}
      </div>
    </>
  );
}
