"use client";

import { useActionState, useMemo, useState } from "react";
import clsx from "clsx";
import { formatCents, centsToInput, parseCents } from "@/lib/money";
import { Button, inputClass } from "@/components/ui";
import type { ActionResult, FormAction } from "@/components/client";

export interface PlanCategory {
  id: string;
  name: string;
  groupName: string;
  /** Usual amount per payday, 0 when none is set. */
  defaultCents: number;
  /** Amount already saved for this payday. */
  currentCents: number;
}

/**
 * The "other jobs" half of a payday plan. Shows what is left to assign as you
 * type, before anything is saved.
 */
export function PlanForm({
  action,
  categories,
  availableCents,
}: {
  action: FormAction;
  categories: PlanCategory[];
  /** Paycheck minus the bills assigned to this payday. */
  availableCents: number;
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(action, undefined);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(categories.map((c) => [c.id, c.currentCents ? centsToInput(c.currentCents) : ""])),
  );
  const [dirty, setDirty] = useState(false);

  const assigned = useMemo(
    () => Object.values(values).reduce((sum, v) => sum + Math.max(0, parseCents(v) ?? 0), 0),
    [values],
  );
  const left = availableCents - assigned;
  const hasDefaults = categories.some((c) => c.defaultCents > 0);
  const groups = useMemo(() => {
    const map = new Map<string, PlanCategory[]>();
    for (const c of categories) map.set(c.groupName, [...(map.get(c.groupName) ?? []), c]);
    return [...map.entries()];
  }, [categories]);

  const set = (id: string, v: string) => {
    setValues((prev) => ({ ...prev, [id]: v }));
    setDirty(true);
  };

  return (
    <form action={formAction} onSubmit={() => setDirty(false)}>
      {state?.error ? (
        <p role="alert" className="mx-4 mb-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-700 sm:mx-5">
          {state.error}
        </p>
      ) : null}

      {hasDefaults ? (
        <div className="px-4 pb-1 sm:px-5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setValues((prev) => {
                const next = { ...prev };
                for (const c of categories) {
                  if (c.defaultCents > 0 && !(parseCents(prev[c.id]) ?? 0)) next[c.id] = centsToInput(c.defaultCents);
                }
                return next;
              });
              setDirty(true);
            }}
          >
            Fill in my usual amounts
          </Button>
        </div>
      ) : null}

      {groups.map(([group, cats]) => (
        <div key={group}>
          <p className="px-4 pt-4 pb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase sm:px-5">{group}</p>
          <ul className="divide-y divide-slate-100">
            {cats.map((c) => (
              <li key={c.id} className="flex min-h-14 items-center gap-3 px-4 py-2 sm:px-5">
                <label htmlFor={`alloc_${c.id}`} className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{c.name}</span>
                  {c.defaultCents > 0 ? (
                    <span className="block text-sm text-slate-500">Usually {formatCents(c.defaultCents)}</span>
                  ) : null}
                </label>
                <div className="relative w-32 shrink-0">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">$</span>
                  <input
                    id={`alloc_${c.id}`}
                    name={`alloc_${c.id}`}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={values[c.id] ?? ""}
                    onChange={(e) => set(c.id, e.target.value)}
                    className={clsx(inputClass, "tabular pl-7 text-right")}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 mt-3 flex items-center justify-between gap-3 rounded-b-2xl border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:px-5 md:bottom-0">
        <div aria-live="polite">
          <p className="text-xs font-medium text-slate-500">
            {left < 0 ? "Over by" : left === 0 ? "Every dollar has a job" : "Left to assign"}
          </p>
          <p
            className={clsx(
              "tabular text-xl font-bold",
              left < 0 ? "text-red-600" : left === 0 ? "text-brand-700" : "text-slate-900",
            )}
          >
            {formatCents(Math.abs(left))}
          </p>
        </div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : !dirty && state?.ok ? "Saved" : "Save plan"}
        </Button>
      </div>
    </form>
  );
}
