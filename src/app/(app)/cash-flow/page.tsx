import Link from "next/link";
import { isRealDate } from "@/lib/csv";
import { requireContext } from "@/lib/auth";
import {
  breakDown,
  BREAKDOWNS,
  capSlices,
  flowTotals,
  foldSlices,
  MORE,
  periodEnd,
  periodLabel,
  PERIODS,
  periodStart,
  type Breakdown,
  type FlowSlice,
  type Period,
} from "@/lib/cash-flow";
import { getFlowTransactions } from "@/lib/cash-flow-data";
import { iconFor } from "@/lib/category-icon";
import { formatCents } from "@/lib/money";
import { layoutSankey } from "@/lib/sankey";
import { FlowBars } from "@/components/charts";
import { Card, EmptyState, IconTile, LinkButton, Money, PageHeader, PeriodNav, Segmented } from "@/components/ui";

export const metadata = { title: "Cash flow" };

const PERIOD_LABELS: Record<Period, string> = { month: "Month", quarter: "Quarter", year: "Year" };
/** How many periods the bar chart shows. */
const BAR_COUNT: Record<Period, number> = { month: 12, quarter: 8, year: 5 };
/** The longest list of payees or categories to show. */
const MAX_ROWS = 100;
const BREAKDOWN_LABELS: Record<Breakdown, string> = { category: "Category", group: "Group", payee: "Payee" };

/** Where the money came from and went, as ribbons sized by amount. */
function FlowDiagram({
  income,
  expenses,
  netCents,
  narrow,
}: {
  income: FlowSlice[];
  expenses: FlowSlice[];
  netCents: number;
  /** The phone version: fewer ribbons, with each amount under its name. */
  narrow?: boolean;
}) {
  const left = foldSlices(income, narrow ? 3 : 5).map((s) => ({ ...s, color: "var(--color-income)" }));
  const right = foldSlices(expenses, narrow ? 7 : 9).map((s) => ({ ...s, color: "var(--color-expense)" }));
  const sum = (items: { cents: number }[]) => items.reduce((n, s) => n + s.cents, 0);
  // Refunds larger than a category's spending are left out above, so measure from what is drawn.
  const gap = sum(left) - sum(right);
  const extra = { key: "balance", icon: null, categoryId: null, cents: Math.abs(gap) };
  if (gap > 0) right.push({ ...extra, name: "Left over", color: "var(--color-income)" });
  if (gap < 0) left.push({ ...extra, name: "From savings or credit", color: "var(--color-slate-400)" });
  const width = narrow ? 340 : 900;
  const rows = Math.max(left.length, right.length);
  const height = Math.max(260, rows * (narrow ? 54 : 42));
  const flow = layoutSankey(left, right, { width, height, gap: narrow ? 32 : 18 });
  const longest = narrow ? 19 : 26;
  const colorOf = (key: string, items: { key: string; color: string }[]) => items.find((s) => s.key === key)!.color;

  return (
    <div className={narrow ? "sm:hidden" : "hidden sm:block"}>
      <svg
        viewBox={`0 -18 ${width} ${height + 36}`}
        className="w-full"
        role="img"
        aria-label={`Income of ${formatCents(sum(income))} flowing to ${right.map((r) => `${r.name} ${formatCents(r.cents)}`).join(", ")}. Net ${formatCents(netCents)}.`}
      >
        {flow.leftPaths.map((d, i) => (
          <path key={flow.left[i].key} d={d} fill={colorOf(flow.left[i].key, left)} opacity={0.22}>
            <title>{`${flow.left[i].name}: ${formatCents(flow.left[i].cents)}`}</title>
          </path>
        ))}
        {flow.rightPaths.map((d, i) => (
          <path
            key={flow.right[i].key}
            d={d}
            fill={colorOf(flow.right[i].key, right)}
            opacity={0.22}
            className="hover:opacity-40"
          >
            <title>{`${flow.right[i].name}: ${formatCents(flow.right[i].cents)}`}</title>
          </path>
        ))}
        <rect
          x={flow.middle.x}
          y={flow.middle.y}
          width={10}
          height={flow.middle.height}
          rx={2}
          fill="var(--color-slate-900)"
        />
        {[
          ...flow.left.map((n) => ({ n, side: "left" as const })),
          ...flow.right.map((n) => ({ n, side: "right" as const })),
        ].map(({ n, side }) => (
          <g key={side + n.key}>
            <rect
              x={n.x}
              y={n.y}
              width={10}
              height={Math.max(1.5, n.height)}
              rx={Math.min(2, n.height / 2)}
              fill={colorOf(n.key, side === "left" ? left : right)}
            />
            <text
              y={n.y + n.height / 2 + (narrow ? -8 : 0)}
              textAnchor={side === "left" ? "start" : "end"}
              dominantBaseline="central"
              fontSize={narrow ? 13 : 14}
              // A soft white edge keeps labels readable where a thin ribbon runs behind them.
              stroke="white"
              strokeOpacity={0.75}
              strokeWidth={4}
              paintOrder="stroke"
            >
              <tspan x={side === "left" ? 18 : width - 18} fontWeight={600} fill="var(--color-slate-900)">
                {n.name.length > longest ? n.name.slice(0, longest - 1) + "…" : n.name}
              </tspan>
              {narrow ? (
                <tspan x={side === "left" ? 18 : width - 18} dy={16} fill="var(--color-slate-600)">
                  {formatCents(n.cents)}
                </tspan>
              ) : (
                <tspan dx={6} fill="var(--color-slate-600)">
                  {formatCents(n.cents)}
                </tspan>
              )}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function SliceList({
  slices: all,
  tone,
  hrefFor,
  showIcons,
}: {
  slices: FlowSlice[];
  tone: "income" | "expense";
  hrefFor: (s: FlowSlice) => string | null;
  showIcons: boolean;
}) {
  const slices = capSlices(all, MAX_ROWS);
  const total = all.reduce((n, s) => n + Math.max(0, s.cents), 0);
  const biggest = slices.reduce((n, s) => Math.max(n, s.cents), 1);
  return (
    <ul className="divide-y divide-slate-100">
      {slices.map((s) => {
        const href = s.key === MORE ? null : hrefFor(s);
        const body = (
          <>
            {showIcons ? <IconTile icon={s.categoryId === "none" ? "❔" : iconFor(s.name, s.icon)} /> : null}
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-3">
                <span className="truncate font-medium text-slate-900">{s.name}</span>
                <span className="shrink-0">
                  <Money cents={s.cents} className="font-semibold text-slate-900" />
                  <span className="tabular ml-2 inline-block w-9 text-right text-sm text-slate-500">
                    {total > 0 && s.cents > 0 ? `${Math.round((s.cents / total) * 100)}%` : ""}
                  </span>
                </span>
              </span>
              <span className="mt-1.5 block h-1.5" aria-hidden>
                <span
                  className={`block h-full rounded-r ${tone === "income" ? "bg-income" : "bg-expense"}`}
                  style={{ width: `${Math.max(0, (s.cents / biggest) * 100)}%` }}
                />
              </span>
            </span>
          </>
        );
        const row = "flex min-h-14 items-center gap-3 px-4 py-2.5 sm:px-5";
        return (
          <li key={s.key}>
            {href ? (
              <Link href={href} className={`${row} hover:bg-slate-50`}>
                {body}
              </Link>
            ) : (
              <div className={row}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export default async function CashFlowPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireContext();
  const params = await searchParams;
  const period = PERIODS.find((p) => p === params.period) ?? "month";
  const by = BREAKDOWNS.find((b) => b === params.by) ?? "category";
  const current = periodStart(ctx.today, period);
  const asked = isRealDate(params.at) ? periodStart(params.at, period) : current;
  const start = asked > current || asked < "1990-01-01" ? current : asked;
  const end = periodEnd(start, period);

  // The chart ends with the current period, unless an older one is open.
  const count = BAR_COUNT[period];
  const oldestRecent = periodStart(current, period, 1 - count);
  const lastBar = start < oldestRecent ? start : current;
  const starts = Array.from({ length: count }, (_, i) => periodStart(lastBar, period, i - count + 1));
  const [all, chosen] = await Promise.all([
    getFlowTransactions(ctx.householdId, starts[0], periodEnd(lastBar, period)),
    getFlowTransactions(ctx.householdId, start, end, { payees: true }),
  ]);

  const href = (next: { period?: Period; at?: string; by?: Breakdown }) => {
    const q = new URLSearchParams();
    const p = next.period ?? period;
    if (p !== "month") q.set("period", p);
    // Changing the period keeps the date, so December opens its quarter or year.
    const at = periodStart(next.at ?? start, p);
    if (at !== periodStart(ctx.today, p)) q.set("at", at);
    const b = next.by ?? by;
    if (b !== "category") q.set("by", b);
    return q.size ? `/cash-flow?${q}` : "/cash-flow";
  };

  const totals = flowTotals(chosen);
  const income = breakDown(chosen, "income", "payee");
  const expenses = breakDown(chosen, "expense", by);
  const label = periodLabel(start, period);
  const list = (extra: Record<string, string>) =>
    `/transactions?${new URLSearchParams({ from: start, to: end, ...extra })}`;

  return (
    <>
      <PageHeader
        wide
        title="Cash flow"
        action={
          <Segmented
            label="Period"
            items={PERIODS.map((p) => ({ label: PERIOD_LABELS[p], href: href({ period: p }), active: p === period }))}
          />
        }
      />

      {all.length ? (
        <Card className="mb-6 p-4 sm:p-5">
          <FlowBars
            bars={starts.map((s) => {
              const last = periodEnd(s, period);
              const t = flowTotals(all.filter((x) => x.date >= s && x.date <= last));
              return {
                label: periodLabel(s, period, true),
                fullLabel: periodLabel(s, period),
                incomeCents: t.incomeCents,
                expenseCents: t.expenseCents,
                href: href({ at: s }),
                selected: s === start,
              };
            })}
          />
        </Card>
      ) : null}

      <div className="mb-4">
        <h2 className="sr-only">{label}</h2>
        <PeriodNav
          label={label}
          prev={href({ at: periodStart(start, period, -1) })}
          next={start < current ? href({ at: periodStart(start, period, 1) }) : undefined}
        />
      </div>

      <Card className="mb-5">
        <dl className="grid grid-cols-2 sm:grid-cols-4">
          {[
            { name: "Income", value: <Money cents={totals.incomeCents} className="text-good-700" /> },
            { name: "Expenses", value: <Money cents={totals.expenseCents} /> },
            {
              name: totals.netCents < 0 ? "Overspent" : "Left over",
              value: <Money cents={Math.abs(totals.netCents)} className={totals.netCents < 0 ? "text-red-600" : ""} />,
            },
            { name: "Savings rate", value: totals.savingsRate === null ? "–" : `${totals.savingsRate}%` },
          ].map((t, i) => (
            <div
              key={t.name}
              className={`border-slate-100 p-4 sm:px-5 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t sm:border-t-0" : ""} ${i === 2 ? "sm:border-l" : ""}`}
            >
              <dt className="text-sm font-medium text-slate-500">{t.name}</dt>
              <dd className="mt-0.5 text-xl font-semibold text-slate-900 sm:text-2xl">{t.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {income.length || expenses.length ? (
        <>
          <Card className="mb-5 p-4 sm:p-5">
            <h3 className="mb-4 text-base font-semibold text-slate-900">Where the money went</h3>
            <FlowDiagram income={income} expenses={expenses} netCents={totals.netCents} />
            <FlowDiagram income={income} expenses={expenses} netCents={totals.netCents} narrow />
          </Card>
          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
            <Card className="overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
                <h3 className="text-base font-semibold text-slate-900">Expenses</h3>
                <Segmented
                  label="Group expenses by"
                  size="sm"
                  items={BREAKDOWNS.map((b) => ({
                    label: BREAKDOWN_LABELS[b],
                    href: href({ by: b }),
                    active: b === by,
                  }))}
                />
              </div>
              {expenses.length ? (
                <SliceList
                  slices={expenses}
                  tone="expense"
                  showIcons={by === "category"}
                  hrefFor={(s) =>
                    s.categoryId ? list({ category: s.categoryId }) : by === "payee" ? list({ q: s.name }) : null
                  }
                />
              ) : (
                <p className="px-5 py-6 text-[15px] text-slate-600">Nothing spent in {label}.</p>
              )}
            </Card>
            <Card className="overflow-hidden">
              <div className="flex min-h-15 items-center border-b border-slate-100 px-4 sm:px-5">
                <h3 className="text-base font-semibold text-slate-900">Income</h3>
              </div>
              {income.length ? (
                <SliceList slices={income} tone="income" showIcons={false} hrefFor={(s) => list({ q: s.name })} />
              ) : (
                <p className="px-5 py-6 text-[15px] text-slate-600">No money in during {label}.</p>
              )}
            </Card>
          </div>
        </>
      ) : (
        <EmptyState
          title={`No transactions in ${label}`}
          action={<LinkButton href="/transactions/import">Upload CSV</LinkButton>}
        >
          Cash flow is worked out from your transactions. Add them by hand, or upload a file from your bank.
        </EmptyState>
      )}
      <p className="mt-4 text-sm text-slate-500">
        Money moved between your accounts and payments to your credit cards are left out, so nothing counts twice.
      </p>
    </>
  );
}
