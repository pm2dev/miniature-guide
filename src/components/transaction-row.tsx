import Link from "next/link";
import { ArrowLeftRight } from "lucide-react";
import { iconFor } from "@/lib/category-icon";
import { Badge, IconTile, Money } from "./ui";

export interface TransactionRowData {
  id: string;
  payee: string;
  amountCents: number;
  transferId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
  /** The bill it paid, if it was matched to one. */
  billName: string | null;
}

/** One transaction in a list. `detail` follows the category, such as the date or the account. */
export function TransactionRow({ t, detail }: { t: TransactionRowData; detail?: string }) {
  const icon = t.categoryName ? iconFor(t.categoryName, t.categoryIcon) : t.billName ? "🧾" : t.amountCents > 0 ? "💵" : "❔";
  return (
    <li>
      <Link href={`/transactions/${t.id}`} className="flex min-h-15 items-center gap-3 px-4 py-2 hover:bg-slate-50 sm:px-5">
        <IconTile icon={t.transferId ? <ArrowLeftRight className="size-4 text-slate-500" /> : icon} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium text-slate-900">{t.payee}</span>
          <span className="flex min-w-0 items-center gap-x-1.5 text-sm text-slate-500">
            {t.categoryName ? (
              <span className="truncate">{t.categoryName}</span>
            ) : t.transferId ? (
              <span>Transfer</span>
            ) : t.billName ? (
              <span className="truncate">Bill: {t.billName}</span>
            ) : t.amountCents > 0 ? (
              <span className="shrink-0">Money in</span>
            ) : (
              <Badge tone="amber">Uncategorised</Badge>
            )}
            {detail ? (
              <>
                <span aria-hidden>·</span>
                <span className="truncate">{detail}</span>
              </>
            ) : null}
          </span>
        </span>
        <Money cents={t.amountCents} signed className="shrink-0 font-semibold" />
      </Link>
    </li>
  );
}
