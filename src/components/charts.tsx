"use client";

import Link from "next/link";
import clsx from "clsx";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatCents, formatShort } from "@/lib/money";

/** Round axis steps that cover [min, max], always including zero when `zero` is set. */
function axisTicks(min: number, max: number, zero: boolean, count = 4): number[] {
  let lo = zero ? Math.min(0, min) : min;
  let hi = zero ? Math.max(0, max) : max;
  if (lo === hi) {
    // A flat line still needs some room above and below it.
    const pad = Math.max(Math.abs(hi) * 0.05, 10_000);
    hi += pad;
    if (lo !== 0) lo -= pad;
  }
  const rough = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= rough)!;
  const ticks: number[] = [];
  for (let v = Math.floor(lo / step) * step; ; v += step) {
    ticks.push(Math.round(v));
    if (v >= hi) break;
  }
  return ticks;
}

export interface LineSeries {
  name: string;
  /** One value per label. A shorter series stops early, such as the month so far. */
  values: number[];
  color: string;
  /** Fills under the line. Use for one series at most. */
  area?: boolean;
  /** The quieter line, for what the main one is compared with. */
  muted?: boolean;
}

/**
 * Money over time. Follows the pointer, a finger or the arrow keys, and
 * carries a table for screen readers. `labels` has one entry per point.
 */
export function LineChart({
  label,
  labels,
  series,
  zero = false,
  className = "h-52",
}: {
  label: string;
  labels: string[];
  series: LineSeries[];
  /** Start the axis at zero. */
  zero?: boolean;
  className?: string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values);
  const ticks = axisTicks(Math.min(...all), Math.max(...all), zero);
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const last = Math.max(1, labels.length - 1);
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const points = (values: number[]) => values.map((v, i) => `${x(i).toFixed(3)},${y(v).toFixed(3)}`);

  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.min(last, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * last))));
  };
  const step = (e: KeyboardEvent) => {
    const by = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    setAt((i) => Math.min(labels.length - 1, Math.max(0, (i ?? labels.length - 1) + by)));
  };
  const shown = at === null ? [] : series.filter((s) => s.values[at] !== undefined);
  // About five dates fit on a computer; phones show the first, middle and last.
  const dates = [...new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (labels.length - 1))))];

  return (
    <figure>
      <div className={clsx("flex gap-2", className)}>
        <div className="relative w-12 shrink-0 text-right text-xs text-slate-500" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="tabular absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
              {formatShort(t)}
            </span>
          ))}
        </div>
        <div
          className="relative min-w-0 flex-1 touch-pan-y rounded-sm outline-offset-4"
          tabIndex={0}
          role="img"
          aria-label={`${label}. Use the left and right arrow keys to read each point.`}
          onPointerMove={follow}
          onPointerDown={follow}
          onPointerLeave={() => setAt(null)}
          onKeyDown={step}
          onBlur={() => setAt(null)}
        >
          {ticks.map((t) => (
            <span
              key={t}
              className={clsx("absolute inset-x-0 h-px", t === 0 ? "bg-slate-300" : "bg-slate-200/80")}
              style={{ top: `${y(t)}%` }}
            />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 size-full overflow-visible"
            aria-hidden
          >
            {series.map((s) => (
              <g key={s.name}>
                {s.area && s.values.length > 1 ? (
                  <polygon
                    points={`0,${y(Math.max(lo, Math.min(0, hi)))} ${points(s.values).join(" ")} ${x(s.values.length - 1)},${y(Math.max(lo, Math.min(0, hi)))}`}
                    fill={s.color}
                    opacity={0.1}
                  />
                ) : null}
                <polyline
                  points={points(s.values).join(" ")}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </svg>
          {at !== null ? <span className="absolute inset-y-0 w-px bg-slate-400" style={{ left: `${x(at)}%` }} /> : null}
          {series.map((s) => {
            // The main line keeps a dot on its latest value.
            const i = at ?? (s.muted ? -1 : s.values.length - 1);
            if (s.values[i] === undefined) return null;
            return (
              <span
                key={s.name}
                className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white"
                style={{ left: `${x(i)}%`, top: `${y(s.values[i])}%`, background: s.color }}
              />
            );
          })}
          {at !== null ? (
            <div
              role="status"
              className="pointer-events-none absolute -top-2 z-10 rounded-lg bg-white px-3 py-2 text-sm whitespace-nowrap shadow-lg ring-1 ring-slate-200"
              style={x(at) > 50 ? { right: `calc(${100 - x(at)}% + 10px)` } : { left: `calc(${x(at)}% + 10px)` }}
            >
              <p className="text-xs font-medium text-slate-500">{labels[at]}</p>
              {shown.map((s) => (
                <p key={s.name} className="mt-0.5 flex items-center gap-2">
                  {series.length > 1 ? (
                    <>
                      <span className="h-0.5 w-3 rounded" style={{ background: s.color }} />
                      <span className="text-slate-600">{s.name}</span>
                    </>
                  ) : null}
                  <span className="tabular ml-auto font-semibold text-slate-900">{formatCents(s.values[at])}</span>
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <div className="relative mt-3 ml-14 h-4 text-xs text-slate-500" aria-hidden>
        {dates.map((i, n) => (
          <span
            key={i}
            className={clsx(
              "absolute whitespace-nowrap",
              n % 2 === 1 && dates.length === 5 && "hidden sm:block",
              i === 0 ? "" : i === labels.length - 1 ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={{ left: `${x(i)}%` }}
          >
            {labels[i]}
          </span>
        ))}
      </div>
      {series.length > 1 ? (
        <figcaption className="mt-3 ml-14 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
          {series.map((s) => (
            <span key={s.name} className="flex items-center gap-2">
              <span className="h-0.5 w-4 rounded" style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </figcaption>
      ) : null}
      {/* The wrapper is what gets hidden: a hidden table still takes up its full height. */}
      <div className="sr-only">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              {series.map((s) => (
                <th key={s.name} scope="col">
                  {s.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={i}>
                <th scope="row">{l}</th>
                {series.map((s) => (
                  <td key={s.name}>{s.values[i] === undefined ? "" : formatCents(s.values[i])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** A tiny line with no axis, for a list row that already shows the number. */
export function Sparkline({ values, className }: { values: number[]; className?: string }) {
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo;
  const pts = values.map(
    (v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${span ? 95 - ((v - lo) / span) * 90 : 50}`,
  );
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className={className} aria-hidden>
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke="var(--color-slate-400)"
        strokeWidth={1.5}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export interface FlowBar {
  label: string;
  fullLabel: string;
  incomeCents: number;
  expenseCents: number;
  href: string;
  selected: boolean;
}

/** Income above the line, spending below it, and a dot for what was left. Tap a bar to open it. */
export function FlowBars({ bars }: { bars: FlowBar[] }) {
  const ticks = axisTicks(
    Math.min(...bars.map((b) => Math.min(0 - b.expenseCents, b.incomeCents))),
    Math.max(...bars.map((b) => Math.max(b.incomeCents, 0 - b.expenseCents))),
    true,
  );
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v: number) => ((hi - v) / (hi - lo)) * 100;
  const size = (v: number) => (Math.max(0, v) / (hi - lo)) * 100;
  return (
    <figure>
      <div className="flex h-60 gap-2">
        <div className="relative w-12 shrink-0 text-right text-xs text-slate-500" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="tabular absolute right-0 -translate-y-1/2" style={{ top: `${y(t)}%` }}>
              {formatShort(Math.abs(t))}
            </span>
          ))}
        </div>
        <div className="relative flex min-w-0 flex-1">
          {ticks.map((t) => (
            <span
              key={t}
              className={clsx("absolute inset-x-0 h-px", t === 0 ? "bg-slate-400" : "bg-slate-200/80")}
              style={{ top: `${y(t)}%` }}
            />
          ))}
          {bars.map((b, i) => {
            const net = b.incomeCents - b.expenseCents;
            const empty = !b.incomeCents && !b.expenseCents;
            return (
              <Link
                key={b.href}
                href={b.href}
                scroll={false}
                aria-current={b.selected ? "true" : undefined}
                aria-label={`${b.fullLabel}: income ${formatCents(b.incomeCents)}, expenses ${formatCents(b.expenseCents)}, net ${formatCents(net)}`}
                className={clsx(
                  "group relative flex-1 rounded-md hover:bg-slate-900/4",
                  b.selected && "bg-slate-900/6",
                )}
              >
                <span
                  className="absolute inset-x-[18%] mx-auto max-w-6 rounded-t bg-income"
                  style={{ top: `${y(Math.max(0, b.incomeCents))}%`, height: `${size(b.incomeCents)}%` }}
                />
                <span
                  className="absolute inset-x-[18%] mx-auto mt-0.5 max-w-6 rounded-b bg-expense"
                  style={{ top: `${y(0)}%`, height: `${size(b.expenseCents)}%` }}
                />
                {empty ? null : (
                  <span
                    className="absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-900 ring-2 ring-white"
                    style={{ top: `${y(net)}%` }}
                  />
                )}
                <span
                  className={clsx(
                    "pointer-events-none absolute top-0 z-10 hidden rounded-lg bg-white px-3 py-2 text-left text-sm whitespace-nowrap shadow-lg ring-1 ring-slate-200",
                    "group-hover:block group-focus-visible:block",
                    i < bars.length / 2 ? "left-full" : "right-full",
                  )}
                >
                  <span className="block text-xs font-medium text-slate-500">{b.fullLabel}</span>
                  {(
                    [
                      ["Income", b.incomeCents, "bg-income"],
                      ["Expenses", b.expenseCents, "bg-expense"],
                      ["Net", net, "bg-slate-900"],
                    ] as const
                  ).map(([name, cents, dot]) => (
                    <span key={name} className="mt-0.5 flex items-center gap-2">
                      <span className={clsx("size-2 rounded-full", dot)} />
                      <span className="text-slate-600">{name}</span>
                      <span className="tabular ml-auto pl-3 font-semibold text-slate-900">{formatCents(cents)}</span>
                    </span>
                  ))}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      <div className="mt-2 ml-14 flex text-center text-xs text-slate-500" aria-hidden>
        {bars.map((b, i) => (
          <span key={b.href} className={clsx("flex-1", b.selected && "font-semibold text-slate-900")}>
            {/* Twelve labels do not fit on a phone, so it skips every other one. */}
            <span className={clsx(bars.length > 8 && i % 2 !== (bars.length - 1) % 2 && "hidden sm:inline")}>
              {b.label}
            </span>
          </span>
        ))}
      </div>
      <figcaption className="mt-3 ml-14 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
        {[
          ["Income", "bg-income"],
          ["Expenses", "bg-expense"],
          ["Net", "bg-slate-900"],
        ].map(([name, dot]) => (
          <span key={name} className="flex items-center gap-2">
            <span className={clsx("size-2.5 rounded-full", dot)} />
            {name}
          </span>
        ))}
      </figcaption>
    </figure>
  );
}
