import { formatDate } from "@/lib/dates";
import type { Goal } from "@/lib/goals";
import { IconTile, Meter, Money } from "./ui";

/** Icon, name, progress and what to set aside. Used on Goals and on the dashboard. */
export function GoalSummary({ goal: g, compact }: { goal: Goal; compact?: boolean }) {
  const done = g.savedCents >= g.targetCents;
  return (
    <>
      <span className="flex items-center gap-3">
        <IconTile icon={g.icon} className={compact ? undefined : "size-11 text-xl"} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-slate-900">{g.name}</span>
          <span className="block truncate text-sm text-slate-500">
            {g.targetDate ? `By ${formatDate(g.targetDate, { weekday: false, year: true })}` : "No date set"}
          </span>
        </span>
        <span className="shrink-0 text-right">
          <Money cents={g.savedCents} className="block font-semibold text-slate-900" />
          <span className="block text-sm text-slate-500">
            of <Money cents={g.targetCents} />
          </span>
        </span>
      </span>
      <Meter percent={g.percent} className="mt-3 h-2" />
      {compact ? null : (
        <span className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm text-slate-600">
          <span className={done ? "font-semibold text-good-700" : undefined}>
            {done ? "Reached" : `${g.percent}% saved`}
            {g.source ? <span className="font-normal text-slate-500"> · {g.source.name}</span> : null}
          </span>
          {g.pace ? (
            <span>
              <Money cents={g.pace.cents} className="font-semibold text-slate-900" /> each payday to make it
            </span>
          ) : null}
        </span>
      )}
    </>
  );
}
