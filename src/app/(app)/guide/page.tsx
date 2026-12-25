import Link from "next/link";
import clsx from "clsx";
import { Check } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { getSetupSteps } from "@/lib/setup";
import { Card, CardHeader, LinkButton, Money, PageHeader, Rows } from "@/components/ui";
import { ROUTINE, TOPICS } from "./content";

export const metadata = { title: "Get started" };

const EXAMPLE = [
  { label: "Paycheck", cents: 200_000 },
  { label: "Bills due before the next payday", cents: -120_000 },
  { label: "Groceries and gas", cents: -55_000 },
  { label: "Emergency fund", cents: -25_000 },
];

export default async function GuidePage() {
  const ctx = await requireContext();
  const steps = await getSetupSteps(ctx.householdId, ctx.today);
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);

  return (
    <>
      <PageHeader title="Get started" subtitle="Set up your budget, then learn the few things you do each payday." />

      <Card className="mb-5 overflow-hidden">
        <CardHeader
          title="Set up your budget"
          subtitle={next ? `${doneCount} of ${steps.length} done` : "All done. You are ready to go."}
        />
        <ol className="mt-2 divide-y divide-slate-100">
          {steps.map((s, i) => (
            <li key={s.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
              <span
                className={clsx(
                  "grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold",
                  s.done ? "bg-brand-600 text-white" : "bg-white text-slate-700 ring-2 ring-slate-300 ring-inset",
                )}
              >
                {s.done ? <Check className="size-4" strokeWidth={3} role="img" aria-label="Done" /> : i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={clsx("font-medium", s.done ? "text-slate-500" : "text-slate-900")}>{s.title}</p>
                {s.done ? null : (
                  <>
                    <p className="mt-0.5 text-[15px] text-slate-600">{s.text}</p>
                    <LinkButton href={s.href} variant={s === next ? "primary" : "secondary"} className="mt-2">
                      {s.action}
                    </LinkButton>
                  </>
                )}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="mb-5 p-4 sm:p-5">
        <h2 className="text-base font-semibold text-slate-900">How Payday works</h2>
        <p className="mt-1 text-[15px] text-slate-600">
          You plan one paycheck at a time. Each bill comes out of the last paycheck on or before its due date, and you
          give the rest a job until nothing is left over. For example:
        </p>
        <dl className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-[15px]">
          {EXAMPLE.map((r) => (
            <div key={r.label} className="flex justify-between gap-3 py-1.5 text-slate-700">
              <dt>{r.label}</dt>
              <dd>
                <Money cents={r.cents} />
              </dd>
            </div>
          ))}
          <div className="mt-1 flex justify-between gap-3 border-t border-slate-200 pt-2.5 pb-1.5 font-semibold text-slate-900">
            <dt>Left to assign</dt>
            <dd>
              <Money cents={EXAMPLE.reduce((sum, r) => sum + r.cents, 0)} />
            </dd>
          </div>
        </dl>
      </Card>

      <Card className="mb-5 overflow-hidden">
        <CardHeader title="Your routine" />
        <Rows className="mt-2">
          {ROUTINE.map((r) => (
            <li key={r.when} className="px-4 py-3 sm:px-5">
              <p className="font-medium text-slate-900">{r.when}</p>
              <p className="mt-0.5 text-[15px] text-slate-600">{r.text}</p>
            </li>
          ))}
        </Rows>
      </Card>

      <Card className="overflow-hidden">
        <CardHeader title="How do I…" subtitle="Tap one to see how." />
        <Rows className="mt-2">
          {TOPICS.map((t) => {
            const List = t.list === "facts" ? "ul" : "ol";
            return (
              <li key={t.id}>
                <details className="group">
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2.5 font-medium text-slate-900 hover:bg-slate-50 sm:px-5 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">{t.title}</span>
                    <span className="text-slate-400 transition-transform group-open:rotate-90" aria-hidden>
                      ›
                    </span>
                  </summary>
                  <div className="px-4 pb-3 sm:px-5">
                    <List
                      className={clsx(
                        "space-y-2 pl-5 text-[15px] text-slate-600",
                        t.list === "facts" ? "list-disc" : "list-decimal",
                      )}
                    >
                      {t.points.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </List>
                    <Link
                      href={t.link.href}
                      className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-brand-700"
                    >
                      {t.link.label} ›
                    </Link>
                  </div>
                </details>
              </li>
            );
          })}
        </Rows>
      </Card>
    </>
  );
}
