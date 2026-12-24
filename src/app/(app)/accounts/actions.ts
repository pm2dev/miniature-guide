"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accounts, ACCOUNT_TYPES, balanceChecks, categories, transactions } from "@/db/schema";
import { isDebtType } from "@/lib/account-types";
import { requireContext } from "@/lib/auth";
import { isRealDate, MAX_MEMO_LENGTH } from "@/lib/csv";
import { parseCents } from "@/lib/money";
import type { ActionResult } from "@/components/client";
import { MAX_CENTS, UUID_RE } from "../settings/shared";

const refresh = () => revalidatePath("/", "layout");
const owned = (householdId: string, id: string) => and(eq(accounts.id, id), eq(accounts.householdId, householdId));
const field = (formData: FormData, name: string) => String(formData.get(name) ?? "").trim();

/** Reads typed money. Debts are typed as what is owed, so the sign flips. Blank is null. */
function readBalance(text: string, debt: boolean): number | null {
  const cents = parseCents(text);
  if (cents === null || Math.abs(cents) > MAX_CENTS) return null;
  return debt ? 0 - cents : cents;
}

function readForm(formData: FormData) {
  const name = field(formData, "name").slice(0, 80);
  const type = ACCOUNT_TYPES.find((t) => t === formData.get("type"));
  if (!type) return { error: "Choose the kind of account." };
  if (!name) return { error: "Give this account a name, like Checking." };
  if (!isDebtType(type)) {
    return { values: { name, type, aprBps: null, monthlyPaymentCents: null, originalDebtCents: null } };
  }

  const optional = (key: string, max: number) => {
    const text = field(formData, key).replace(/%$/, "");
    if (!text) return null;
    const n = parseCents(text);
    return n === null || n < 0 || n > max ? undefined : n;
  };
  const aprBps = optional("apr", 10_000);
  if (aprBps === undefined) return { error: "Enter the interest rate as a percentage from 0 to 100, like 19.99." };
  const monthlyPaymentCents = optional("payment", MAX_CENTS);
  if (monthlyPaymentCents === undefined) return { error: "Enter the monthly payment, like 150.00." };
  const originalDebtCents = optional("original", MAX_CENTS);
  if (originalDebtCents === undefined) return { error: "Enter the original amount, like 12000.00, or leave it blank." };
  return { values: { name, type, aprBps, monthlyPaymentCents, originalDebtCents } };
}

export async function createAccount(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  const text = field(formData, "balance");
  const balanceCents = text ? readBalance(text, isDebtType(values.type)) : 0;
  if (balanceCents === null) return { error: "Enter the balance, like 1200.00." };
  const id = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(accounts)
      .values({ householdId: ctx.householdId, ...values, startingBalanceCents: balanceCents })
      .returning({ id: accounts.id });
    await tx
      .insert(balanceChecks)
      .values({ householdId: ctx.householdId, accountId: row.id, date: ctx.today, balanceCents });
    return row.id;
  });
  refresh();
  redirect(isDebtType(values.type) ? `/accounts/${id}` : "/accounts");
}

export async function updateAccount(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  const [account] = UUID_RE.test(id) ? await db.select().from(accounts).where(owned(ctx.householdId, id)) : [];
  if (!account) return { error: "That account no longer exists." };
  if (isDebtType(account.type) !== isDebtType(values.type)) return { error: "Choose the kind of account." };
  await db.update(accounts).set(values).where(owned(ctx.householdId, id));
  refresh();
  redirect(`/accounts/${id}`);
}

/** Records the real balance as of today. Everything dated before now is taken to be part of it. */
export async function updateBalance(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const [account] = UUID_RE.test(id) ? await db.select().from(accounts).where(owned(ctx.householdId, id)) : [];
  if (!account) return { error: "That account no longer exists." };
  const balanceCents = readBalance(field(formData, "balance"), isDebtType(account.type));
  if (balanceCents === null) return { error: "Enter the balance, like 1200.00." };
  const checkedAt = new Date();
  await db
    .insert(balanceChecks)
    .values({ householdId: ctx.householdId, accountId: id, date: ctx.today, balanceCents, checkedAt })
    .onConflictDoUpdate({
      target: [balanceChecks.accountId, balanceChecks.date],
      set: { balanceCents, checkedAt },
    });
  refresh();
  return { ok: true, message: "Balance updated." };
}

/**
 * Moves money between two accounts, or records a debt payment. A debt payment
 * may leave out where the money came from, for people who upload that
 * account's transactions and would otherwise count it twice.
 */
export async function createTransfer(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const fromId = field(formData, "fromId") || null;
  const toId = field(formData, "toId");
  const categoryId = field(formData, "categoryId") || null;
  const date = field(formData, "date");
  const memo = field(formData, "memo").slice(0, MAX_MEMO_LENGTH) || null;
  const amountCents = parseCents(formData.get("amount"));

  if (!UUID_RE.test(toId)) return { error: "Choose the account the money goes to." };
  if (fromId && !UUID_RE.test(fromId)) return { error: "Choose the account the money comes from." };
  if (fromId === toId) return { error: "Choose two different accounts." };
  if (amountCents === null || amountCents <= 0 || amountCents > MAX_CENTS) {
    return { error: "Enter an amount above zero, like 150.00." };
  }
  if (!isRealDate(date)) return { error: "Pick the date." };

  const rows = await db
    .select()
    .from(accounts)
    .where(
      and(
        eq(accounts.householdId, ctx.householdId),
        eq(accounts.archived, false),
        inArray(accounts.id, fromId ? [fromId, toId] : [toId]),
      ),
    );
  const to = rows.find((a) => a.id === toId);
  const from = rows.find((a) => a.id === fromId);
  if (!to || (fromId && !from)) return { error: "That account no longer exists. Choose another one." };
  if (!from && !isDebtType(to.type)) return { error: "Choose the account the money comes from." };
  if (categoryId) {
    if (!from) return { error: "To use a category, choose the account the money comes from." };
    const [category] = UUID_RE.test(categoryId)
      ? await db
          .select({ id: categories.id })
          .from(categories)
          .where(and(eq(categories.id, categoryId), eq(categories.householdId, ctx.householdId)))
      : [];
    if (!category) return { error: "That category no longer exists. Choose another one." };
  }

  const transferId = randomUUID();
  const shared = { householdId: ctx.householdId, date, memo, transferId, source: "manual" as const };
  const debt = isDebtType(to.type);
  await db.transaction(async (tx) => {
    await tx.insert(transactions).values({
      ...shared,
      accountId: to.id,
      amountCents,
      payee: from ? `${debt ? "Payment" : "Transfer"} from ${from.name}` : "Payment",
      dedupeKey: `transfer:${transferId}`,
    });
    if (from) {
      await tx.insert(transactions).values({
        ...shared,
        accountId: from.id,
        amountCents: -amountCents,
        payee: `${debt ? "Payment" : "Transfer"} to ${to.name}`,
        categoryId,
        dedupeKey: `transfer:${transferId}`,
      });
    }
  });
  refresh();
  redirect(`/accounts/${to.id}`);
}

export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  await db.update(accounts).set({ archived }).where(owned(ctx.householdId, id));
  refresh();
  redirect("/accounts");
}

export async function deleteAccount(id: string): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  await db.delete(accounts).where(owned(ctx.householdId, id));
  refresh();
  redirect("/accounts");
}
