import type { AccountType } from "@/db/schema";
import { isDebtType } from "./account-types";
import { diffDays, endOfMonth, formatDate, startOfMonth, ymd, type ISODate } from "./dates";

/** What cash flow needs to know about a transaction. */
export interface FlowTransaction {
  date: ISODate;
  amountCents: number;
  payee: string;
  accountType: AccountType;
  isTransfer: boolean;
  /** The bill it paid, if it was matched to one. */
  billName: string | null;
  /** The kind of debt that bill pays down, if any. */
  billDebtType: AccountType | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  groupName: string | null;
}

/**
 * Whether a transaction is money earned, money spent, or neither.
 * - Transfers are neither.
 * - Paying a credit card is neither: the purchases on the card already count.
 * - Money into a debt with no category is a payment to it, so it is not income.
 * - Money in with a category is a refund, so it lowers spending.
 */
export function classify(t: FlowTransaction): "income" | "expense" | null {
  if (t.isTransfer || t.amountCents === 0 || t.billDebtType === "credit") return null;
  if (t.amountCents < 0 || t.categoryId) return "expense";
  return isDebtType(t.accountType) || t.billName ? null : "income";
}

export interface FlowTotals {
  incomeCents: number;
  /** Positive when money was spent. */
  expenseCents: number;
  netCents: number;
  /** Share of income kept, in whole percent. Null without income. */
  savingsRate: number | null;
}

export function flowTotals(transactions: FlowTransaction[]): FlowTotals {
  let incomeCents = 0;
  let expenseCents = 0;
  for (const t of transactions) {
    const kind = classify(t);
    if (kind === "income") incomeCents += t.amountCents;
    else if (kind === "expense") expenseCents -= t.amountCents;
  }
  const netCents = incomeCents - expenseCents;
  return {
    incomeCents,
    expenseCents,
    netCents,
    savingsRate: incomeCents > 0 ? Math.round((netCents / incomeCents) * 100) : null,
  };
}

export const BREAKDOWNS = ["category", "group", "payee"] as const;
export type Breakdown = (typeof BREAKDOWNS)[number];

export interface FlowSlice {
  key: string;
  name: string;
  icon: string | null;
  cents: number;
  /** Set when the slice is one category; "none" for uncategorised. */
  categoryId: string | null;
}

/** Splits income or spending into slices, biggest first. */
export function breakDown(transactions: FlowTransaction[], kind: "income" | "expense", by: Breakdown): FlowSlice[] {
  const slices = new Map<string, FlowSlice>();
  for (const t of transactions) {
    if (classify(t) !== kind) continue;
    const cents = kind === "income" ? t.amountCents : 0 - t.amountCents;
    const slice = ((): Omit<FlowSlice, "cents"> => {
      if (by === "payee" || kind === "income") {
        return { key: t.payee.trim().toLowerCase(), name: t.payee.trim(), icon: null, categoryId: null };
      }
      if (t.categoryId && t.categoryName) {
        return by === "group"
          ? { key: `g:${t.groupName}`, name: t.groupName ?? "Other", icon: null, categoryId: null }
          : { key: t.categoryId, name: t.categoryName, icon: t.categoryIcon, categoryId: t.categoryId };
      }
      if (t.billName) return { key: "bills", name: "Bills", icon: "🧾", categoryId: null };
      return { key: "none", name: "Uncategorised", icon: "❔", categoryId: "none" };
    })();
    const found = slices.get(slice.key);
    if (found) found.cents += cents;
    else slices.set(slice.key, { ...slice, cents });
  }
  return [...slices.values()].filter((s) => s.cents !== 0).sort((a, b) => b.cents - a.cents);
}

/** Keeps the biggest `max` slices and folds the rest into "Everything else". */
export function foldSlices(slices: FlowSlice[], max: number): FlowSlice[] {
  const positive = slices.filter((s) => s.cents > 0);
  if (positive.length <= max) return positive;
  const rest = positive.slice(max - 1);
  return [
    ...positive.slice(0, max - 1),
    { key: "rest", name: "Everything else", icon: null, categoryId: null, cents: rest.reduce((n, s) => n + s.cents, 0) },
  ];
}

/** The key of the slice capSlices adds. Payees are trimmed, so none can start with a space. */
export const MORE = " more";

/** The first `max` slices, and one more that adds up whatever is left. */
export function capSlices(slices: FlowSlice[], max: number): FlowSlice[] {
  if (slices.length <= max) return slices;
  const rest = slices.slice(max);
  return [
    ...slices.slice(0, max),
    {
      key: MORE,
      name: `${rest.length.toLocaleString("en-US")} more`,
      icon: null,
      categoryId: null,
      cents: rest.reduce((n, s) => n + s.cents, 0),
    },
  ];
}

// ── Periods ─────────────────────────────────────────────────────────────────

export const PERIODS = ["month", "quarter", "year"] as const;
export type Period = (typeof PERIODS)[number];
const PERIOD_MONTHS: Record<Period, number> = { month: 1, quarter: 3, year: 12 };

/** The first day of the month, quarter or year holding `d`, moved by `offset` periods. */
export function periodStart(d: ISODate, period: Period, offset = 0): ISODate {
  const [y, m] = d.split("-").map(Number);
  const size = PERIOD_MONTHS[period];
  const first = Math.floor((m - 1) / size) * size + 1;
  return ymd(y, first + offset * size, 1);
}

export function periodEnd(start: ISODate, period: Period): ISODate {
  const [y, m] = start.split("-").map(Number);
  return endOfMonth(ymd(y, m + PERIOD_MONTHS[period] - 1, 1));
}

export function periodLabel(start: ISODate, period: Period, short = false): string {
  const [y, m] = start.split("-").map(Number);
  if (period === "year") return String(y);
  if (period === "quarter") return short ? `Q${Math.ceil(m / 3)}` : `Q${Math.ceil(m / 3)} ${y}`;
  const month = formatDate(start, { weekday: false }).split(" ")[0];
  return short ? month : monthName(start);
}

/** "December 2026". */
export function monthName(d: ISODate): string {
  const [y, m] = d.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(Date.UTC(y, m - 1, 1)),
  );
}

/** Spending so far at the end of each day of the month holding `month`, through `through`. */
export function cumulativeSpending(transactions: FlowTransaction[], month: ISODate, through: ISODate): number[] {
  const start = startOfMonth(month);
  const end = endOfMonth(month) < through ? endOfMonth(month) : through;
  const days = new Array<number>(Math.max(0, diffDays(end, start) + 1)).fill(0);
  for (const t of transactions) {
    if (t.date >= start && t.date <= end && classify(t) === "expense") days[diffDays(t.date, start)] -= t.amountCents;
  }
  for (let i = 1; i < days.length; i++) days[i] += days[i - 1];
  return days;
}
