import Link from "next/link";
import clsx from "clsx";
import { addDays, endOfMonth, formatDate, toUTC, type ISODate } from "@/lib/dates";
import { formatCents, formatShort } from "@/lib/money";
import { Card } from "@/components/ui";

interface Bill {
  id: string;
  billId: string;
  name: string;
  dueDate: ISODate;
  amountCents: number;
  status: "due" | "paid" | "skipped";
}
interface Payday {
  id: string;
  date: ISODate;
  name: string;
  amountCents: number;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** How many entries a day shows before "+2 more". */
const MAX_SHOWN = 3;

/** A month of due dates and paydays. Phones show dots; the list beside it has the details. */
export function BillCalendar({
  month,
  today,
  bills,
  paydays,
}: {
  /** The first of the month. */
  month: ISODate;
  today: ISODate;
  bills: Bill[];
  paydays: Payday[];
}) {
  const first = addDays(month, -toUTC(month).getUTCDay());
  const end = endOfMonth(month);
  const last = addDays(end, 6 - toUTC(end).getUTCDay());
  const days: ISODate[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);

  return (
    <Card className="overflow-hidden">
      <table className="w-full table-fixed border-collapse">
        <thead>
          <tr>
            {WEEKDAYS.map((w) => (
              <th key={w} scope="col" className="py-2 text-xs font-medium text-slate-500">
                <span aria-hidden>{w.slice(0, 3)}</span>
                <span className="sr-only">{w}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: days.length / 7 }, (_, w) => (
            <tr key={w}>
              {days.slice(w * 7, w * 7 + 7).map((d) => {
                const inMonth = d >= month && d <= end;
                const entries = [
                  ...paydays
                    .filter((p) => p.date === d)
                    .map((p) => ({
                      key: p.id,
                      href: `/paydays/${p.id}`,
                      name: p.name,
                      cents: p.amountCents,
                      tone: "bg-good-50 text-good-700",
                      dot: "bg-good-500",
                      state: "payday",
                    })),
                  ...bills
                    .filter((b) => b.dueDate === d)
                    .map((b) => {
                      const late = b.status === "due" && d < today;
                      return {
                        key: b.id,
                        href: `/bills/${b.billId}`,
                        name: b.name,
                        cents: b.amountCents,
                        tone:
                          b.status === "paid"
                            ? "bg-slate-100 text-slate-500 line-through"
                            : late
                              ? "bg-red-50 text-red-700"
                              : "bg-brand-50 text-brand-800",
                        dot: b.status === "paid" ? "bg-slate-300" : late ? "bg-red-500" : "bg-brand-500",
                        state: b.status === "paid" ? "paid" : late ? "overdue" : "due",
                      };
                    }),
                ];
                return (
                  <td
                    key={d}
                    className={clsx(
                      "h-14 border-t border-slate-100 p-1 align-top not-first:border-l sm:h-26",
                      !inMonth && "bg-slate-50",
                    )}
                  >
                    <time
                      dateTime={d}
                      aria-label={formatDate(d)}
                      className={clsx(
                        "mx-auto grid size-6 place-items-center rounded-full text-xs font-medium sm:mx-0",
                        d === today ? "bg-slate-900 text-white" : inMonth ? "text-slate-700" : "text-slate-400",
                      )}
                    >
                      {Number(d.slice(8))}
                    </time>
                    <div className="mt-1 flex flex-wrap justify-center gap-1 sm:hidden" aria-hidden>
                      {entries.slice(0, 4).map((e) => (
                        <span key={e.key} className={clsx("size-1.5 rounded-full", e.dot)} />
                      ))}
                    </div>
                    <ul className="mt-1 hidden space-y-1 sm:block">
                      {entries.slice(0, MAX_SHOWN).map((e) => (
                        <li key={e.key}>
                          <Link
                            href={e.href}
                            title={`${e.name}, ${formatCents(e.cents)}, ${e.state}`}
                            className={clsx("flex gap-1 rounded px-1.5 py-0.5 text-xs font-medium", e.tone)}
                          >
                            <span className="min-w-0 flex-1 truncate">{e.name}</span>
                            <span className="tabular hidden shrink-0 xl:inline">{formatShort(e.cents)}</span>
                            <span className="sr-only">{e.state}</span>
                          </Link>
                        </li>
                      ))}
                      {entries.length > MAX_SHOWN ? (
                        <li className="px-1.5 text-xs text-slate-500">+{entries.length - MAX_SHOWN} more</li>
                      ) : null}
                    </ul>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-600" aria-hidden>
        {[
          ["Payday", "bg-good-500"],
          ["Due", "bg-brand-500"],
          ["Overdue", "bg-red-500"],
          ["Paid", "bg-slate-300"],
        ].map(([name, dot]) => (
          <span key={name} className="flex items-center gap-1.5">
            <span className={clsx("size-2 rounded-full", dot)} />
            {name}
          </span>
        ))}
      </p>
    </Card>
  );
}
