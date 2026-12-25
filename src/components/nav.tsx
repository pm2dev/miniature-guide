"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import {
  ArrowLeftRight,
  BookOpen,
  CalendarClock,
  ChartNoAxesColumn,
  Ellipsis,
  Landmark,
  LayoutDashboard,
  Repeat,
  Settings,
  ShieldCheck,
  Target,
  TrendingDown,
  WalletCards,
  type LucideIcon,
} from "lucide-react";

interface Item {
  href: string;
  label: string;
  icon: LucideIcon;
}

const DASHBOARD: Item = { href: "/", label: "Dashboard", icon: LayoutDashboard };
const ACCOUNTS: Item = { href: "/accounts", label: "Accounts", icon: Landmark };
const TRANSACTIONS: Item = { href: "/transactions", label: "Transactions", icon: ArrowLeftRight };
const CASH_FLOW: Item = { href: "/cash-flow", label: "Cash flow", icon: ChartNoAxesColumn };
const BUDGET: Item = { href: "/budget", label: "Budget", icon: WalletCards };
const PAYDAYS: Item = { href: "/paydays", label: "Paydays", icon: CalendarClock };
const RECURRING: Item = { href: "/bills", label: "Recurring", icon: Repeat };
const GOALS: Item = { href: "/goals", label: "Goals", icon: Target };
const DEBT: Item = { href: "/debt", label: "Debt payoff", icon: TrendingDown };
const GUIDE: Item = { href: "/guide", label: "Get started", icon: BookOpen };
const SETTINGS: Item = { href: "/settings", label: "Settings", icon: Settings };
const ADMIN: Item = { href: "/admin", label: "Admin", icon: ShieldCheck };

const MAIN = [DASHBOARD, ACCOUNTS, TRANSACTIONS, CASH_FLOW, PAYDAYS, BUDGET, RECURRING, GOALS, DEBT];
const footer = (isAdmin: boolean) => (isAdmin ? [GUIDE, SETTINGS, ADMIN] : [GUIDE, SETTINGS]);

/** The phone tab bar. Everything else is under More. */
const TABS = [DASHBOARD, TRANSACTIONS, PAYDAYS, BUDGET, { href: "/more", label: "More", icon: Ellipsis }];

const isActive = (pathname: string, href: string) =>
  href === "/" ? pathname === "/" || pathname === "/customize" : pathname === href || pathname.startsWith(href + "/");

function SidebarLink({ href, label, icon: Icon }: Item) {
  const active = isActive(usePathname(), href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={clsx(
        "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px]",
        active ? "bg-slate-200/70 font-semibold text-slate-900" : "font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900",
      )}
    >
      <Icon className={clsx("size-[18px]", active && "text-brand-600")} aria-hidden />
      {label}
    </Link>
  );
}

/** Sidebar on tablets and desktops. */
export function Sidebar({ householdName, isAdmin }: { householdName: string; isAdmin: boolean }) {
  return (
    <aside className="fixed inset-y-0 left-0 hidden w-56 flex-col overflow-y-auto border-r border-slate-200 bg-slate-50 px-3 py-5 md:flex">
      <Link href="/" className="mb-5 flex items-center gap-2.5 px-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-900 text-lg font-bold text-white">$</span>
        <span className="min-w-0">
          <span className="block text-base leading-tight font-bold text-slate-900">Payday</span>
          <span className="block truncate text-xs text-slate-500">{householdName}</span>
        </span>
      </Link>
      <nav aria-label="Main" className="flex flex-col gap-0.5">
        {MAIN.map((i) => (
          <SidebarLink key={i.href} {...i} />
        ))}
      </nav>
      <nav aria-label="Help and settings" className="mt-auto flex flex-col gap-0.5 pt-6">
        {footer(isAdmin).map((i) => (
          <SidebarLink key={i.href} {...i} />
        ))}
      </nav>
    </aside>
  );
}

/** Bottom tab bar on phones. */
export function TabBar() {
  const pathname = usePathname();
  const inTabs = TABS.some((t) => isActive(pathname, t.href));
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid max-w-lg grid-cols-5">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href) || (href === "/more" && !inTabs);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px]",
                  active ? "font-semibold text-slate-900" : "font-medium text-slate-500",
                )}
              >
                <Icon className={clsx("size-[22px]", active && "text-brand-600")} aria-hidden />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The More screen on phones: every page that has no tab of its own. */
export function MoreLinks({ isAdmin }: { isAdmin: boolean }) {
  return (
    <ul className="divide-y divide-slate-100">
      {[...MAIN.filter((i) => !TABS.includes(i)), ...footer(isAdmin)].map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link href={href} className="flex min-h-14 items-center gap-3 px-4 hover:bg-slate-50">
            <Icon className="size-5 text-slate-500" aria-hidden />
            <span className="flex-1 font-medium text-slate-900">{label}</span>
            <span className="text-slate-400" aria-hidden>
              ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
