import Link from "next/link";
import clsx from "clsx";
import { Check } from "lucide-react";
import { formatDate, relativeDays, type ISODate } from "@/lib/dates";
import type { PlanBill } from "@/lib/plan";
import { setOccurrenceStatus } from "@/app/(app)/paydays/actions";
import { Badge, Money } from "./ui";

/** Round check button that marks one due date of a bill paid or unpaid. */
export function PaidToggle({ bill }: { bill: Pick<PlanBill, "id" | "status" | "name"> }) {
  const paid = bill.status === "paid";
  return (
    <form action={setOccurrenceStatus.bind(null, bill.id, paid ? "due" : "paid")} className="shrink-0">
      <button
        type="submit"
        aria-label={paid ? `Mark ${bill.name} as not paid` : `Mark ${bill.name} as paid`}
        aria-pressed={paid}
        className="grid size-11 cursor-pointer place-items-center rounded-full"
      >
        <span
          className={clsx(
            "grid size-7 place-items-center rounded-full ring-2 ring-inset transition-colors",
            paid ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-transparent ring-slate-300",
          )}
        >
          <Check className="size-4" strokeWidth={3} aria-hidden />
        </span>
      </button>
    </form>
  );
}

/** Name, due date and badges for one due date of a bill. */
export function BillSummary({ bill, today, href }: { bill: PlanBill; today: ISODate; href?: string }) {
  const overdue = bill.status === "due" && bill.dueDate < today;
  const name = (
    <span className={clsx("block truncate font-medium", bill.status === "paid" ? "text-slate-500" : "text-slate-900")}>
      {bill.name}
    </span>
  );
  return (
    <div className="min-w-0 flex-1">
      {href ? <Link href={href}>{name}</Link> : name}
      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-500">
        <span className={clsx(overdue && "font-medium text-red-600")}>
          {bill.status === "paid"
            ? `Paid${bill.paidOn ? " " + formatDate(bill.paidOn, { weekday: false }) : ""}`
            : `Due ${formatDate(bill.dueDate)} (${relativeDays(bill.dueDate, today)})`}
        </span>
        {bill.autopay ? <Badge tone="blue">Autopay</Badge> : null}
        {bill.kind === "subscription" ? <Badge>Subscription</Badge> : null}
      </span>
    </div>
  );
}

export function BillAmount({ bill }: { bill: PlanBill }) {
  return (
    <Money
      cents={bill.amountCents}
      className={clsx("shrink-0 font-semibold", bill.status === "paid" ? "text-slate-400 line-through" : "text-slate-900")}
    />
  );
}
