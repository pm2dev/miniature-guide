import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { accounts, categories, importBatches, transactions } from "@/db/schema";
import { dedupeKeys, normalizePayee } from "./dedupe";
import type { NormalizedTransaction } from "./types";

/** Rows per INSERT, to stay well under Postgres's parameter limit. */
const CHUNK = 500;

/**
 * The single way imported transactions get into the database, for CSV uploads
 * and bank sync alike. Rows must already be validated. Throws if the account is
 * not in the household.
 */
export async function ingestTransactions({
  householdId,
  userId,
  accountId,
  source,
  filename,
  transactions: rows,
}: {
  householdId: string;
  /** Null for background syncs with no signed-in user. */
  userId: string | null;
  accountId: string;
  source: "csv" | "plaid";
  filename?: string | null;
  transactions: NormalizedTransaction[];
}): Promise<{ imported: number; duplicates: number; batchId: string }> {
  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.householdId, householdId)));
  if (!account) throw new Error("Account not found in this household");

  // The category most recently used for each payee.
  const past = await db
    .select({ payee: transactions.payee, categoryId: transactions.categoryId })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .where(
      and(
        eq(transactions.householdId, householdId),
        eq(categories.householdId, householdId),
        eq(categories.archived, false),
        isNotNull(transactions.categoryId),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt));
  const categoryByPayee = new Map<string, string>();
  for (const p of past) {
    const key = normalizePayee(p.payee);
    if (p.categoryId && !categoryByPayee.has(key)) categoryByPayee.set(key, p.categoryId);
  }

  const keys = dedupeKeys(rows);

  return db.transaction(async (tx) => {
    const [batch] = await tx
      .insert(importBatches)
      .values({ householdId, accountId, source, filename: filename ?? null, createdBy: userId })
      .returning({ id: importBatches.id });

    const values = rows.map((row, i) => ({
      householdId,
      accountId,
      date: row.date,
      amountCents: row.amountCents,
      payee: row.payee,
      memo: row.memo ?? null,
      categoryId: categoryByPayee.get(normalizePayee(row.payee)) ?? null,
      source,
      externalId: row.externalId ?? null,
      dedupeKey: keys[i],
      importBatchId: batch.id,
    }));

    let imported = 0;
    for (let i = 0; i < values.length; i += CHUNK) {
      const inserted = await tx
        .insert(transactions)
        .values(values.slice(i, i + CHUNK))
        .onConflictDoNothing({ target: [transactions.accountId, transactions.dedupeKey] })
        .returning({ id: transactions.id });
      imported += inserted.length;
    }
    const duplicates = rows.length - imported;

    await tx
      .update(importBatches)
      .set({ importedCount: imported, duplicateCount: duplicates })
      .where(and(eq(importBatches.id, batch.id), eq(importBatches.householdId, householdId)));

    return { imported, duplicates, batchId: batch.id };
  });
}
