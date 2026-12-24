"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, ACCOUNT_TYPES } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { parseCents } from "@/lib/money";
import type { ActionResult } from "@/components/client";
import { MAX_CENTS, UUID_RE } from "../shared";

function readForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const type = ACCOUNT_TYPES.find((t) => t === formData.get("type"));
  const balanceText = String(formData.get("balance") ?? "").trim();
  const startingBalanceCents = balanceText ? parseCents(balanceText) : 0;
  if (!name) return { error: "Give this account a name, like Checking." };
  if (!type) return { error: "Choose the kind of account." };
  if (startingBalanceCents === null || Math.abs(startingBalanceCents) > MAX_CENTS) {
    return { error: "Enter the starting balance, like 1200.00 or -350.00." };
  }
  return { values: { name, type, startingBalanceCents } };
}

const owned = (householdId: string, id: string) => and(eq(accounts.id, id), eq(accounts.householdId, householdId));

export async function createAccount(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  await db.insert(accounts).values({ householdId: ctx.householdId, ...values });
  revalidatePath("/", "layout");
  redirect("/settings/accounts");
}

export async function updateAccount(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  const rows = UUID_RE.test(id)
    ? await db.update(accounts).set(values).where(owned(ctx.householdId, id)).returning({ id: accounts.id })
    : [];
  if (!rows.length) return { error: "That account no longer exists." };
  revalidatePath("/", "layout");
  redirect("/settings/accounts");
}

export async function setAccountArchived(id: string, archived: boolean): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  await db.update(accounts).set({ archived }).where(owned(ctx.householdId, id));
  revalidatePath("/", "layout");
  redirect("/settings/accounts");
}

export async function deleteAccount(id: string): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  await db.delete(accounts).where(owned(ctx.householdId, id));
  revalidatePath("/", "layout");
  redirect("/settings/accounts");
}
