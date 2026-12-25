"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { BookOpen, CalendarDays, Home, Landmark, ListChecks, PiggyBank, Receipt, Settings, ShieldCheck, TrendingDown, type LucideIcon } from "lucide-react";

/** Items without `short` are left off the phone tab bar; Home and Settings link to them. */
const ITEMS: { href: string; label: string; short?: string; icon: LucideIcon }[] = [
  { href: "/", label: "Home", short: "Home", icon: Home },
  { href: "/paydays", label: "Paydays", short: "Paydays", icon: CalendarDays },
  { href: "/bills", label: "Bills & subscriptions", short: "Bills", icon: ListChecks },
  { href: "/budget", label: "Spending money", short: "Spending", icon: PiggyBank },
  { href: "/transactions", label: "Transactions", short: "Activity", icon: Receipt },
  { href: "/accounts", label: "Accounts", icon: Landmark },
  { href: "/debt", label: "Debt payoff", icon: TrendingDown },
  { href: "/settings", label: "Settings", short: "Settings", icon: Settings },
];

const ADMIN_ITEM = { href: "/admin", label: "Admin", icon: ShieldCheck };

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

/** Sidebar on tablets and desktops. */
export function Sidebar({ householdName, isAdmin }: { householdName: string; isAdmin: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-slate-200 bg-white px-3 py-5 md:flex">
      <Link href="/" className="mb-6 flex items-center gap-2.5 px-3">
        <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-lg font-bold text-white">$</span>
        <span className="min-w-0">
          <span className="block text-[15px] font-bold leading-tight text-slate-900">Payday</span>
          <span className="block truncate text-xs text-slate-500">{householdName}</span>
        </span>
      </Link>
      <nav className="flex flex-col gap-1">
        {(isAdmin ? [...ITEMS, ADMIN_ITEM] : ITEMS).map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium",
                active ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100",
              )}
            >
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
      {/* Phones reach the guide from Home and Settings; the tab bar is full. */}
      <Link
        href="/guide"
        aria-current={isActive(pathname, "/guide") ? "page" : undefined}
        className={clsx(
          "mt-auto flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium",
          isActive(pathname, "/guide") ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100",
        )}
      >
        <BookOpen className="size-5" aria-hidden />
        Get started
      </Link>
    </aside>
  );
}

/** Bottom tab bar on phones. */
export function TabBar() {
  const pathname = usePathname();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-6">
        {ITEMS.filter((i) => i.short).map(({ href, short, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium",
                  active ? "text-brand-700" : "text-slate-500",
                )}
              >
                <Icon className="size-[22px]" aria-hidden />
                {short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
