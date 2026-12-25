"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { accounts, billOccurrences, categories, transactions } from "@/db/schema";
import { syncDebtPayment } from "@/lib/accounts";
import { requireContext } from "@/lib/auth";
import { isRealDate, MAX_CENTS, MAX_IMPORT_ROWS, MAX_MEMO_LENGTH, MAX_PAYEE_LENGTH } from "@/lib/csv";
import { parseCents } from "@/lib/money";
import { ingestTransactions } from "@/lib/providers/ingest";
import type { ActionResult } from "@/components/client";
import { isUUID } from "./ids";

const refresh = () => revalidatePath("/", "layout");

/** Reads and checks the fields shared by the add and edit forms. */
async function readForm(householdId: string, formData: FormData) {
  const date = String(formData.get("date") ?? "");
  const payee = String(formData.get("payee") ?? "").trim().slice(0, MAX_PAYEE_LENGTH);
  const memo = String(formData.get("memo") ?? "").trim().slice(0, MAX_MEMO_LENGTH) || null;
  const cents = parseCents(formData.get("amount"));
  const direction = formData.get("direction") === "in" ? "in" : "out";
  const accountId = String(formData.get("accountId") ?? "");
  const categoryId = String(formData.get("categoryId") ?? "") || null;

  if (!isRealDate(date)) return { error: "Pick the date of the transaction." };
  if (!payee) return { error: "Enter who you paid, or who paid you." };
  if (cents === null || cents <= 0 || cents > MAX_CENTS) {
    return { error: "Enter an amount above zero, like 12.50." };
  }
  if (!isUUID(accountId)) return { error: "Choose an account." };
  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.householdId, householdId)));
  if (!account) return { error: "That account no longer exists. Choose another one." };
  if (categoryId) {
    const [category] = isUUID(categoryId)
      ? await db
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.id, categoryId), eq(categories.householdId, householdId)))
      : [];
    if (!category) return { error: "That category no longer exists. Choose another one." };
  }

  return {
    values: { date, payee, memo, accountId, categoryId, amountCents: direction === "in" ? cents : -cents },
  };
}

export async function createTransaction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const form = await readForm(ctx.householdId, formData);
  if (!form.values) return { error: form.error };
  await db.insert(transactions).values({
    ...form.values,
    householdId: ctx.householdId,
    source: "manual",
    dedupeKey: `manual:${randomUUID()}`,
  });
  refresh();
  redirect("/transactions");
}

export async function updateTransaction(
  transactionId: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireContext();
  if (!isUUID(transactionId)) return { error: "That transaction no longer exists." };
  const mine = and(eq(transactions.id, transactionId), eq(transactions.householdId, ctx.householdId));
  const [existing] = await db.select().from(transactions).where(mine);
  if (!existing) return { error: "That transaction no longer exists." };
  if (existing.transferId) return { error: "Transfers and debt payments cannot be edited here." };

  const form = await readForm(ctx.householdId, formData);
  if (!form.values) return { error: form.error };
  const values = form.values;

  if (values.accountId !== existing.accountId) {
    const [clash] = await db
      .select({ id: transactions.id })
      .from(transactions)
      .where(
        and(
          eq(transactions.householdId, ctx.householdId),
          eq(transactions.accountId, values.accountId),
          eq(transactions.dedupeKey, existing.dedupeKey),
        ),
      );
    if (clash) return { error: "That account already has this same transaction." };
  }

  const billOccurrenceId = String(formData.get("billOccurrenceId") ?? "") || null;
  const newLink = billOccurrenceId !== existing.billOccurrenceId;
  let occurrenceStatus: string | null = null;
  if (billOccurrenceId) {
    const [occurrence] = isUUID(billOccurrenceId)
      ? await db
          .select({ status: billOccurrences.status })
          .from(billOccurrences)
          .where(and(eq(billOccurrences.id, billOccurrenceId), eq(billOccurrences.householdId, ctx.householdId)))
      : [];
    if (!occurrence || (newLink && occurrence.status !== "due")) {
      return { error: "That bill is no longer waiting to be paid. Reload the page and choose again." };
    }
    occurrenceStatus = occurrence.status;
  }

  await db.transaction(async (tx) => {
    await tx.update(transactions).set({ ...values, billOccurrenceId }).where(mine);
    // A new link marks the bill paid. An unchanged link only follows date edits,
    // so a bill the user has since marked unpaid stays unpaid.
    if (billOccurrenceId && (newLink || occurrenceStatus === "paid")) {
      await tx
        .update(billOccurrences)
        .set({ status: "paid", paidOn: values.date })
        .where(and(eq(billOccurrences.id, billOccurrenceId), eq(billOccurrences.householdId, ctx.householdId)));
      await syncDebtPayment(tx, ctx.householdId, billOccurrenceId);
    }
  });
  refresh();
  redirect("/transactions");
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  const ctx = await requireContext();
  if (isUUID(transactionId)) {
    const [existing] = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.id, transactionId), eq(transactions.householdId, ctx.householdId)));
    // A payment that follows a bill is undone by marking the bill unpaid.
    if (existing?.transferId && existing.billOccurrenceId) redirect(`/transactions/${transactionId}`);
    if (existing) {
      await db.delete(transactions).where(
        and(
          eq(transactions.householdId, ctx.householdId),
          // Both sides of a transfer go together.
          existing.transferId ? eq(transactions.transferId, existing.transferId) : eq(transactions.id, transactionId),
        ),
      );
    }
    refresh();
  }
  redirect("/transactions");
}

const rowsSchema = z
  .array(
    z.object({
      date: z.string().refine(isRealDate),
      amountCents: z.number().int().min(-MAX_CENTS).max(MAX_CENTS),
      payee: z.string().trim().min(1).max(MAX_PAYEE_LENGTH),
      memo: z.string().max(MAX_MEMO_LENGTH).nullish(),
    }),
  )
  .min(1)
  .max(MAX_IMPORT_ROWS);

export type ImportState = { error?: string; result?: { imported: number; duplicates: number } } | undefined;

export async function importCsv(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const ctx = await requireContext();
  const accountId = String(formData.get("accountId") ?? "");
  const filename = String(formData.get("filename") ?? "").slice(0, 200) || null;

  if (!isUUID(accountId)) return { error: "Choose an account." };
  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.householdId, ctx.householdId)));
  if (!account) return { error: "That account no longer exists. Choose another one." };

  let json: unknown;
  try {
    json = JSON.parse(String(formData.get("transactions") ?? ""));
  } catch {
    return { error: "The file did not come through. Choose it again and retry." };
  }
  if (Array.isArray(json) && json.length > MAX_IMPORT_ROWS) {
    return { error: `You can import up to 5,000 rows at a time. Split the file and import each part.` };
  }
  const parsed = rowsSchema.safeParse(json);
  if (!parsed.success) return { error: "Some rows in this file are not valid. Check the columns and try again." };

  const { imported, duplicates } = await ingestTransactions({
    householdId: ctx.householdId,
    userId: ctx.user.id,
    accountId: account.id,
    source: "csv",
    filename,
    transactions: parsed.data,
  });
  refresh();
  return { result: { imported, duplicates } };
}
