import clsx from "clsx";

/** How much of a debt is paid. The numbers are always written next to it. */
export function ProgressBar({ percent, className }: { percent: number; className?: string }) {
  return (
    <div className={clsx("h-2.5 overflow-hidden rounded-full bg-slate-100", className)} aria-hidden>
      <div className="h-full rounded-full bg-brand-500" style={{ width: `${percent}%` }} />
    </div>
  );
}
