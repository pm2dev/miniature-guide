import "server-only";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { accounts, billOccurrences, bills, categories, transactions } from "@/db/schema";

/** Transactions for a list, newest first. Always limited to the household. */
export function listTransactions(householdId: string, filters: (SQL | undefined)[], limit: number, offset = 0) {
  return db
    .select({
      id: transactions.id,
      date: transactions.date,
      payee: transactions.payee,
      amountCents: transactions.amountCents,
      transferId: transactions.transferId,
      accountName: accounts.name,
      categoryName: categories.name,
      categoryIcon: categories.icon,
      billName: bills.name,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .leftJoin(billOccurrences, eq(billOccurrences.id, transactions.billOccurrenceId))
    .leftJoin(bills, eq(bills.id, billOccurrences.billId))
    .where(and(eq(transactions.householdId, householdId), ...filters))
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
    .limit(limit)
    .offset(offset);
}
