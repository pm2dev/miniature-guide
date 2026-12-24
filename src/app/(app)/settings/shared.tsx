import Link from "next/link";
import type { ReactNode } from "react";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Largest amount accepted in a form ($10,000,000), safely inside the integer columns. */
export const MAX_CENTS = 1_000_000_000;

export const BACK_TO_SETTINGS = { href: "/settings", label: "Settings" };

/** A full-width tappable list row. Use inside <Rows>. */
export function LinkRow({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-slate-50 sm:px-5">
        {children}
        <span className="text-slate-400" aria-hidden>
          ›
        </span>
      </Link>
    </li>
  );
}
