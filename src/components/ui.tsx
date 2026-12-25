import Link from "next/link";
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";
import { formatCents } from "@/lib/money";

/**
 * Shared UI primitives. Server-component safe (no hooks). Interactive pieces
 * live in ./client.tsx. Touch targets are at least 44px tall.
 */

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors",
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600",
    "disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none whitespace-nowrap",
    size === "md" ? "min-h-11 px-4 text-[15px]" : "min-h-9 px-3 text-sm",
    variant === "primary" && "bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800",
    variant === "secondary" && "bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50",
    variant === "ghost" && "text-slate-700 hover:bg-slate-100",
    variant === "danger" && "bg-white text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-50",
    className,
  );
}

export function Button({
  variant,
  size,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button {...props} className={buttonClass(variant, size, className)} />;
}

export function LinkButton({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link {...props} className={buttonClass(variant, size, className)} />;
}

export const inputClass =
  "block w-full min-h-11 rounded-lg border-0 bg-white px-3 text-slate-900 ring-1 ring-inset ring-slate-300 " +
  "placeholder:text-slate-400 focus:ring-2 focus:ring-inset focus:ring-brand-600 outline-none";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={clsx(inputClass, className)} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select {...props} className={clsx(inputClass, "pr-8", className)} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea {...props} className={clsx(inputClass, "py-2", className)} />;
}

/** Dollar amount field. Submits text like "1,234.56"; parse with parseCents(). */
export function MoneyInput({ className, ...props }: ComponentProps<"input">) {
  return (
    <div className={clsx("relative", className)}>
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500">$</span>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        {...props}
        className={clsx(inputClass, "pl-7 tabular")}
      />
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={clsx("block", className)}>
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-sm text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function Checkbox({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3">
      <input type="checkbox" {...props} className="size-5 rounded accent-brand-600" />
      <span className="text-[15px] text-slate-800">{label}</span>
    </label>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={clsx("rounded-xl bg-white shadow-[0_1px_2px_rgb(20_32_58/0.04)] ring-1 ring-slate-200", className)} />;
}

export function CardHeader({ title, action, subtitle }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 px-4 pt-4 sm:px-5">
      <div>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
  back,
  wide,
}: {
  title: string;
  /** Lets the page use the full width on computers. For overviews, not forms. */
  wide?: boolean;
  subtitle?: ReactNode;
  action?: ReactNode;
  /** Optional back link, e.g. { href: "/bills", label: "Bills" }. */
  back?: { href: string; label: string };
}) {
  return (
    <header className="mb-5" data-wide={wide || undefined}>
      {back ? (
        <Link href={back.href} className="mb-2 inline-flex min-h-9 items-center text-sm font-medium text-brand-700">
          ‹ {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle ? <p className="mt-1 text-[15px] text-slate-600">{subtitle}</p> : null}
        </div>
        {action ? <div className="flex shrink-0 gap-2">{action}</div> : null}
      </div>
    </header>
  );
}

export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="px-6 py-10 text-center">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      {children ? <p className="mx-auto mt-2 max-w-md text-[15px] text-slate-600">{children}</p> : null}
      {action ? <div className="mt-5 flex justify-center gap-2">{action}</div> : null}
    </Card>
  );
}

type Tone = "neutral" | "green" | "amber" | "red" | "blue";

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={clsx(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-slate-100 text-slate-700",
        tone === "green" && "bg-good-100 text-good-700",
        tone === "amber" && "bg-amber-100 text-amber-800",
        tone === "red" && "bg-red-100 text-red-700",
        tone === "blue" && "bg-sky-100 text-sky-800",
      )}
    >
      {children}
    </span>
  );
}

/** Formatted dollars. `signed` marks money in with a plus sign and green. */
export function Money({
  cents,
  signed,
  className,
}: {
  cents: number;
  signed?: boolean;
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "tabular",
        signed && (cents > 0 ? "text-good-700" : "text-slate-900"),
        className,
      )}
    >
      {signed && cents > 0 ? "+" : ""}
      {formatCents(cents)}
    </span>
  );
}

/** A list inside a Card: rows separated by hairlines. */
export function Rows({ children, className }: { children: ReactNode; className?: string }) {
  return <ul className={clsx("divide-y divide-slate-100", className)}>{children}</ul>;
}

export function Row({ children, className }: { children: ReactNode; className?: string }) {
  return <li className={clsx("flex min-h-14 items-center gap-3 px-4 py-2.5 sm:px-5", className)}>{children}</li>;
}

/** An emoji in a round tile, beside a category, goal or transaction. */
export function IconTile({ icon, className }: { icon: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden
      className={clsx("grid size-9 shrink-0 place-items-center rounded-full bg-slate-100 text-base leading-none", className)}
    >
      {icon}
    </span>
  );
}

/** A thin progress bar. The numbers are always written next to it. */
export function Meter({ percent, tone = "good", className }: { percent: number; tone?: "good" | "over"; className?: string }) {
  return (
    <div className={clsx("h-1.5 overflow-hidden rounded-full bg-slate-100", className)} aria-hidden>
      <div
        className={clsx("h-full rounded-full", tone === "over" ? "bg-red-500" : "bg-good-500")}
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
    </div>
  );
}

/** A row of links that switch what a page or card shows. */
export function Segmented({
  label,
  items,
  size = "md",
  className,
}: {
  label: string;
  items: { label: string; href: string; active: boolean }[];
  size?: Size;
  className?: string;
}) {
  return (
    <nav aria-label={label} className={clsx("inline-flex max-w-full rounded-lg bg-slate-100 p-0.5", className)}>
      {items.map((i) => (
        <Link
          key={i.label}
          href={i.href}
          scroll={false}
          aria-current={i.active ? "true" : undefined}
          className={clsx(
            "inline-flex items-center justify-center rounded-md font-semibold whitespace-nowrap",
            size === "md" ? "min-h-10 px-3.5 text-sm" : "min-h-9 min-w-10 px-2 text-xs",
            i.active ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}

/** "‹ December 2026 ›". A missing link greys out that arrow. */
export function PeriodNav({ label, prev, next }: { label: string; prev?: string; next?: string }) {
  const arrow = (href: string | undefined, text: string, glyph: string) =>
    href ? (
      <Link
        href={href}
        scroll={false}
        aria-label={text}
        className="grid size-11 place-items-center rounded-lg text-xl text-slate-700 hover:bg-slate-100"
      >
        {glyph}
      </Link>
    ) : (
      <span className="grid size-11 place-items-center text-xl text-slate-300" aria-hidden>
        {glyph}
      </span>
    );
  return (
    <div className="inline-flex items-center rounded-lg bg-white ring-1 ring-slate-200 ring-inset">
      {arrow(prev, "Earlier", "‹")}
      <span className="min-w-32 text-center text-sm font-semibold text-slate-900" aria-live="polite">
        {label}
      </span>
      {arrow(next, "Later", "›")}
    </div>
  );
}
