import "server-only";
import { and, eq, gte, lte, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { accounts, billOccurrences, bills, categories, transactions } from "@/db/schema";
import type { FlowTransaction } from "./cash-flow";
import type { ISODate } from "./dates";

/**
 * The household's transactions in [from, to] with what ./cash-flow.ts needs to
 * sort them. Ones that sort the same way on the same day are added together by
 * the database, so a long history stays quick. Payees are blank unless asked
 * for, because keeping them apart means far more rows.
 */
export async function getFlowTransactions(
  householdId: string,
  from: ISODate,
  to: ISODate,
  { payees = false } = {},
): Promise<FlowTransaction[]> {
  const debt = alias(accounts, "debt");
  const isTransfer = sql`${transactions.transferId} is not null`;
  return db
    .select({
      date: transactions.date,
      amountCents: sql<number>`sum(${transactions.amountCents})`.mapWith(Number),
      payee: payees ? transactions.payee : sql<string>`''`,
      accountType: accounts.type,
      isTransfer: sql<boolean>`${isTransfer}`,
      billName: bills.name,
      billDebtType: debt.type,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      groupName: categories.groupName,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(billOccurrences, eq(billOccurrences.id, transactions.billOccurrenceId))
    .leftJoin(bills, eq(bills.id, billOccurrences.billId))
    .leftJoin(debt, eq(debt.id, bills.debtAccountId))
    .where(and(eq(transactions.householdId, householdId), gte(transactions.date, from), lte(transactions.date, to)))
    .groupBy(
      transactions.date,
      // Money in and money out sort differently, so they are never added together.
      sql`sign(${transactions.amountCents})`,
      accounts.type,
      isTransfer,
      bills.name,
      debt.type,
      transactions.categoryId,
      categories.name,
      categories.icon,
      categories.groupName,
      ...(payees ? [transactions.payee] : []),
    );
}
