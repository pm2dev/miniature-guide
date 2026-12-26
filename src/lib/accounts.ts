import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, balanceChecks, billOccurrences, bills, transactions } from "@/db/schema";
import { isDebtType } from "./account-types";
import { balanceAt, type BalanceTransaction } from "./balance";
import { addDays, endOfMonth, startOfMonth, type ISODate } from "./dates";
import { balanceSeries, rangeStart, sampleDates, sumSeries, type Range } from "./net-worth";
import { monthlyEquivalentCents } from "./schedule";

export type AccountRow = typeof accounts.$inferSelect;
export interface AccountWithBalance extends AccountRow {
  balanceCents: number;
  /** The date the balance was last checked against the bank, if ever. */
  checkedOn: ISODate | null;
}

/** All of the household's accounts, archived ones included, oldest first. */
export async function getAccounts(householdId: string): Promise<AccountWithBalance[]> {
  const latest = db
    .selectDistinctOn([balanceChecks.accountId], {
      accountId: balanceChecks.accountId,
      date: balanceChecks.date,
      balanceCents: balanceChecks.balanceCents,
      checkedAt: balanceChecks.checkedAt,
    })
    .from(balanceChecks)
    .where(eq(balanceChecks.householdId, householdId))
    .orderBy(balanceChecks.accountId, desc(balanceChecks.date))
    .as("latest");
  // Same rule as isAfterCheck in ./balance.ts.
  const counted = or(
    isNull(latest.date),
    sql`${transactions.date} > ${latest.date}`,
    sql`${transactions.date} = ${latest.date} and ${transactions.source} = 'manual' and ${transactions.createdAt} > ${latest.checkedAt}`,
  );
  const rows = await db
    .select({
      account: accounts,
      checkedOn: latest.date,
      checkedCents: latest.balanceCents,
      sumCents: sql<number>`coalesce(sum(${transactions.amountCents}) filter (where ${counted}), 0)`.mapWith(Number),
    })
    .from(accounts)
    .leftJoin(latest, eq(latest.accountId, accounts.id))
    .leftJoin(transactions, eq(transactions.accountId, accounts.id))
    .where(eq(accounts.householdId, householdId))
    .groupBy(accounts.id, latest.date, latest.balanceCents)
    .orderBy(asc(accounts.createdAt), asc(accounts.name));
  return rows.map((r) => ({
    ...r.account,
    checkedOn: r.checkedOn,
    balanceCents: (r.checkedCents ?? r.account.startingBalanceCents) + r.sumCents,
  }));
}

export interface BalanceHistory {
  dates: ISODate[];
  /** Each account's balance on each date. Debts are negative. */
  byAccount: Map<string, number[]>;
  /** All of them added together. */
  totals: number[];
}

/**
 * How the given accounts' balances moved over a range. Goes back no further
 * than the first thing recorded. A balance before an account's first check is
 * worked back from its transactions.
 */
export async function getBalanceHistory(
  householdId: string,
  accountRows: AccountWithBalance[],
  today: ISODate,
  range: Range,
): Promise<BalanceHistory> {
  const ids = accountRows.map((a) => a.id);
  if (!ids.length) return { dates: [], byAccount: new Map(), totals: [] };
  const [checks, txns] = await Promise.all([
    db
      .select()
      .from(balanceChecks)
      .where(and(eq(balanceChecks.householdId, householdId), inArray(balanceChecks.accountId, ids))),
    getDailyTotals(householdId, ids),
  ]);
  const earliest = [...checks, ...txns].reduce((min, r) => (r.date < min ? r.date : min), today);
  const dates = sampleDates(rangeStart(range, today, earliest), today);
  const byAccount = balanceSeries(
    accountRows.map((a) => ({
      id: a.id,
      startingBalanceCents: a.startingBalanceCents,
      checks: checks.filter((c) => c.accountId === a.id),
      transactions: txns.filter((t) => t.accountId === a.id),
    })),
    dates,
  );
  return { dates, byAccount, totals: sumSeries(byAccount.values(), dates.length) };
}

export interface Debt extends AccountWithBalance {
  /** What is owed, as a positive number. Zero or less means paid off. */
  owedCents: number;
  /** What progress is measured from. */
  startCents: number;
  /** Regular payment per month: the linked bills' total, or what was typed on the account. */
  paymentCents: number;
  linkedBills: { id: string; name: string }[];
}

/** Turns debt accounts into debts with their regular payment. Archived ones are left out. */
export async function getDebts(
  householdId: string,
  today: ISODate,
  all?: AccountWithBalance[],
): Promise<Debt[]> {
  const [rows, linked] = await Promise.all([
    all ?? getAccounts(householdId),
    db
      .select()
      .from(bills)
      .where(
        and(
          eq(bills.householdId, householdId),
          eq(bills.active, true),
          isNotNull(bills.debtAccountId),
          or(isNull(bills.endDate), gte(bills.endDate, today)),
        ),
      )
      .orderBy(asc(bills.name)),
  ]);
  return rows
    .filter((a) => isDebtType(a.type) && !a.archived)
    .map((a) => {
      const mine = linked.filter((b) => b.debtAccountId === a.id);
      const fromBills = mine.reduce((n, b) => n + monthlyEquivalentCents(b.amountCents, b.frequency), 0);
      return {
        ...a,
        owedCents: 0 - a.balanceCents,
        startCents: a.originalDebtCents ?? 0 - a.startingBalanceCents,
        paymentCents: fromBills || (a.monthlyPaymentCents ?? 0),
        linkedBills: mine.map((b) => ({ id: b.id, name: b.name })),
      };
    });
}

/**
 * Each account's transactions added up by day, for working out past balances.
 * The database does the adding, so an account with a very long history costs no
 * more than its number of days. Transactions typed in on the day of a balance
 * check stay separate by when they were added, because isAfterCheck in
 * ./balance.ts needs that. On any other day only the date matters.
 */
async function getDailyTotals(
  householdId: string,
  accountIds: string[],
): Promise<(BalanceTransaction & { accountId: string })[]> {
  const typedAt = sql<Date | null>`case when ${transactions.source} = 'manual' and ${balanceChecks.id} is not null then ${transactions.createdAt} end`
    .mapWith(transactions.createdAt)
    .as("typed_at");
  const rows = await db
    .select({
      accountId: transactions.accountId,
      date: transactions.date,
      typedAt,
      amountCents: sql<number>`sum(${transactions.amountCents})`.mapWith(Number),
    })
    .from(transactions)
    .leftJoin(
      balanceChecks,
      and(eq(balanceChecks.accountId, transactions.accountId), eq(balanceChecks.date, transactions.date)),
    )
    .where(and(eq(transactions.householdId, householdId), inArray(transactions.accountId, accountIds)))
    .groupBy(transactions.accountId, transactions.date, sql`typed_at`);
  return rows.map(({ typedAt, ...r }) => ({
    ...r,
    source: typedAt ? "manual" : "csv",
    createdAt: typedAt ?? new Date(0),
  }));
}

/**
 * Total owed at the end of each month, oldest first, for up to `months` months
 * ending with the current one. Starts with the month the first debt was added.
 */
export async function getDebtHistory(
  householdId: string,
  debts: Debt[],
  today: ISODate,
  months = 6,
): Promise<{ month: ISODate; owedCents: number }[]> {
  if (!debts.length) return [];
  const firstAdded = debts.reduce((min, d) => (d.createdAt < min ? d.createdAt : min), debts[0].createdAt);
  const from = startOfMonth(firstAdded.toISOString().slice(0, 10));
  const ends: ISODate[] = [];
  for (let end = addDays(startOfMonth(today), -1); ends.length < months - 1 && end >= from; ) {
    ends.unshift(end);
    end = addDays(startOfMonth(end), -1);
  }
  const current = { month: endOfMonth(today), owedCents: debts.reduce((n, d) => n + Math.max(0, d.owedCents), 0) };
  if (!ends.length) return [current];

  const [checks, txns] = await Promise.all([
    db.select().from(balanceChecks).where(eq(balanceChecks.householdId, householdId)),
    getDailyTotals(
      householdId,
      debts.map((d) => d.id),
    ),
  ]);
  const past = ends.map((end) => ({
    month: end,
    owedCents: debts.reduce((n, d) => {
      const balance = balanceAt(
        d.startingBalanceCents,
        checks.filter((c) => c.accountId === d.id),
        txns.filter((t) => t.accountId === d.id),
        end,
      );
      return n + Math.max(0, 0 - balance);
    }, 0),
  }));
  return [...past, current];
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Keeps a debt in step with the bill that pays it. Call inside the same
 * database transaction after changing a due date's status, paid date or amount.
 * While the due date is paid, the debt account has one matching payment; when
 * it is not, that payment is removed. Safe to call more than once.
 */
export async function syncDebtPayment(tx: Tx, householdId: string, occurrenceId: string): Promise<void> {
  const [row] = await tx
    .select({ occurrence: billOccurrences, bill: bills })
    .from(billOccurrences)
    .innerJoin(bills, eq(bills.id, billOccurrences.billId))
    .where(and(eq(billOccurrences.id, occurrenceId), eq(billOccurrences.householdId, householdId)));
  if (!row) return;
  const { occurrence, bill } = row;
  const dedupeKey = `bill:${occurrenceId}`;
  const [existing] = await tx
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(eq(transactions.householdId, householdId), eq(transactions.dedupeKey, dedupeKey)));

  if (occurrence.status !== "paid" || !occurrence.paidOn || occurrence.amountCents <= 0) {
    if (existing) await tx.delete(transactions).where(eq(transactions.id, existing.id));
    return;
  }
  const values = { date: occurrence.paidOn, amountCents: occurrence.amountCents, payee: `Payment: ${bill.name}` };
  if (existing) {
    // Stays on the debt it was paid to, even if the bill has since been linked elsewhere.
    await tx.update(transactions).set(values).where(eq(transactions.id, existing.id));
  } else if (bill.debtAccountId) {
    // The payment may already be there, when the debt's own imported transaction was matched to the bill.
    const [matched] = await tx
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.accountId, bill.debtAccountId), eq(transactions.billOccurrenceId, occurrenceId)));
    if (matched) return;
    await tx
      .insert(transactions)
      .values({
        ...values,
        householdId,
        accountId: bill.debtAccountId,
        billOccurrenceId: occurrenceId,
        transferId: sql`gen_random_uuid()`,
        source: "manual",
        dedupeKey,
      })
      .onConflictDoNothing();
  }
}
