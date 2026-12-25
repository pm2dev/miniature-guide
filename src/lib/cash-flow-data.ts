import "server-only";
import { and, eq, gte, lte } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { accounts, billOccurrences, bills, categories, transactions } from "@/db/schema";
import type { FlowTransaction } from "./cash-flow";
import type { ISODate } from "./dates";

/** The household's transactions in [from, to] with what ./cash-flow.ts needs to sort them. */
export async function getFlowTransactions(householdId: string, from: ISODate, to: ISODate): Promise<FlowTransaction[]> {
  const debt = alias(accounts, "debt");
  return db
    .select({
      date: transactions.date,
      amountCents: transactions.amountCents,
      payee: transactions.payee,
      accountType: accounts.type,
      transferId: transactions.transferId,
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
    .where(and(eq(transactions.householdId, householdId), gte(transactions.date, from), lte(transactions.date, to)));
}
