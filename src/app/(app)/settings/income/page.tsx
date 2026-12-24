import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { incomeSources } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { FREQUENCY_LABELS, monthlyEquivalentCents, nextOccurrence } from "@/lib/schedule";
import { Badge, Card, EmptyState, LinkButton, Money, PageHeader, Rows } from "@/components/ui";
import { BACK_TO_SETTINGS, LinkRow } from "../shared";

export const metadata = { title: "Paychecks" };

export default async function IncomePage() {
  const ctx = await requireContext();
  const sources = await db
    .select()
    .from(incomeSources)
    .where(eq(incomeSources.householdId, ctx.householdId))
    .orderBy(asc(incomeSources.createdAt));
  const add = <LinkButton href="/settings/income/new">Add paycheck</LinkButton>;

  return (
    <>
      <PageHeader
        back={BACK_TO_SETTINGS}
        title="Paychecks"
        subtitle="Your paydays are created from these schedules."
        action={sources.length ? add : undefined}
      />
      {sources.length === 0 ? (
        <EmptyState title="No paychecks yet" action={add}>
          Add the paychecks you get and Payday will lay out every payday for you.
        </EmptyState>
      ) : (
        <Card className="overflow-hidden">
          <Rows>
            {sources.map((s) => {
              const next = s.active ? nextOccurrence(s, ctx.today) : null;
              return (
                <LinkRow key={s.id} href={`/settings/income/${s.id}`}>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2 font-semibold text-slate-900">
                      <span className="truncate">{s.name}</span>
                      {s.active ? null : <Badge tone="amber">Paused</Badge>}
                    </span>
                    <span className="block text-sm text-slate-500">
                      {FREQUENCY_LABELS[s.frequency]}
                      {next ? ` · next ${formatDate(next)}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <Money cents={s.amountCents} className="block font-semibold text-slate-900" />
                    <span className="block text-sm text-slate-500">
                      <Money cents={monthlyEquivalentCents(s.amountCents, s.frequency)} /> a month
                    </span>
                  </span>
                </LinkRow>
              );
            })}
          </Rows>
        </Card>
      )}
    </>
  );
}
