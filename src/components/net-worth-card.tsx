import { getBalanceHistory, type AccountWithBalance, type BalanceHistory } from "@/lib/accounts";
import { formatDate, type ISODate } from "@/lib/dates";
import { RANGES, type Range } from "@/lib/net-worth";
import { LineChart } from "./charts";
import { Card, Money, Segmented } from "./ui";

const RANGE_TEXT: Record<Range, string> = {
  "1M": "in the last month",
  "3M": "in the last 3 months",
  "6M": "in the last 6 months",
  "1Y": "in the last year",
  ALL: "since you started",
};

export const readRange = (value: unknown): Range => RANGES.find((r) => r === value) ?? "3M";

/** "+$420.00 in the last 3 months". Green when it moved the right way. */
export function Change({ from, to, range, dates }: { from: number; to: number; range: Range; dates: ISODate[] }) {
  if (dates.length < 2) return <p className="mt-1 text-sm text-slate-500">Your history starts today.</p>;
  return (
    <p className="mt-1 text-sm text-slate-500">
      {to === from ? "No change" : <Money cents={to - from} signed className="font-semibold" />} {RANGE_TEXT[range]}
    </p>
  );
}

/** A balance over time with range buttons. `sign` is -1 for debts, so owing more goes up. */
export function BalanceCard({
  title,
  history,
  values,
  range,
  href,
  today,
}: {
  title: string;
  history: Pick<BalanceHistory, "dates">;
  values: number[];
  range: Range;
  /** The page the range buttons reload. */
  href: string;
  today: ISODate;
}) {
  const now = values.at(-1) ?? 0;
  const otherYear = history.dates[0]?.slice(0, 4) !== today.slice(0, 4);
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="text-3xl font-semibold tracking-tight text-slate-900">
            <Money cents={now} className="[font-variant-numeric:normal]" />
          </p>
          <Change from={values[0] ?? 0} to={now} range={range} dates={history.dates} />
        </div>
        <Segmented
          label="Time range"
          size="sm"
          items={RANGES.map((r) => ({ label: r, href: `${href}?range=${r}`, active: r === range }))}
        />
      </div>
      {values.length > 1 ? (
        <LineChart
          label={`${title} over time`}
          labels={history.dates.map((d) => formatDate(d, { weekday: false, year: otherYear }))}
          series={[{ name: title, values, color: "var(--color-chart-1)", area: true }]}
        />
      ) : (
        <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
          The chart fills in as days pass, or right away when you upload older transactions.
        </p>
      )}
    </Card>
  );
}

export async function NetWorthCard({
  householdId,
  accounts,
  range,
  href,
  today,
}: {
  householdId: string;
  accounts: AccountWithBalance[];
  range: Range;
  href: string;
  today: ISODate;
}) {
  const history = await getBalanceHistory(householdId, accounts, today, range);
  return <BalanceCard title="Net worth" history={history} values={history.totals} range={range} href={href} today={today} />;
}
