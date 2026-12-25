import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { count, eq } from "drizzle-orm";
import { db } from "@/db";
import { incomeSources } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { getPlanWindow } from "@/lib/plan";
import { getSetupSteps, HIDE_SETUP_COOKIE } from "@/lib/setup";
import { readRange } from "@/components/net-worth-card";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { loadLayout } from "./customize/layout-data";
import { SetupCard } from "./guide/setup-card";
import { WIDGET_VIEWS } from "./widgets";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string | string[] }> }) {
  const ctx = await requireContext();
  const [{ sources }] = await db
    .select({ sources: count() })
    .from(incomeSources)
    .where(eq(incomeSources.householdId, ctx.householdId));
  if (sources === 0) redirect("/welcome");

  const [{ plans, unassigned }, layout, params] = await Promise.all([
    getPlanWindow(ctx.householdId, ctx.today),
    loadLayout(),
    searchParams,
  ]);
  // Read after getPlanWindow, which creates the payday the "plan" step links to.
  const [setupSteps, jar] = await Promise.all([getSetupSteps(ctx.householdId, ctx.today), cookies()]);
  const visible = layout.filter((w) => !w.hidden);
  const data = { ctx, plans, unassigned, range: readRange(params.range) };

  return (
    <>
      <PageHeader
        wide
        title={`Hi, ${ctx.user.name.split(" ")[0]}`}
        subtitle={formatDate(ctx.today, { year: true })}
        action={
          <>
            <LinkButton href="/guide" variant="secondary" size="sm" className="md:hidden">
              Guide
            </LinkButton>
            <LinkButton href="/customize" variant="secondary" size="sm">
              Customize
            </LinkButton>
          </>
        }
      />
      {jar.has(HIDE_SETUP_COOKIE) ? null : <SetupCard steps={setupSteps} />}
      {/* Columns, not a grid, so cards of different heights pack without gaps. */}
      <div className="gap-5 lg:columns-2">
        {visible.map(({ id }) => {
          const View = WIDGET_VIEWS[id];
          return (
            <div key={id} className="break-inside-avoid pb-5">
              <View {...data} />
            </div>
          );
        })}
      </div>
      {visible.length ? null : (
        <EmptyState title="Your dashboard is empty" action={<LinkButton href="/customize">Customize</LinkButton>}>
          Every card is hidden. Turn some back on.
        </EmptyState>
      )}
    </>
  );
}
