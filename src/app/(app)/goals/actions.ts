"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, categories, goals } from "@/db/schema";
import { isDebtType } from "@/lib/account-types";
import { requireContext, type AppContext } from "@/lib/auth";
import { parseIcon } from "@/lib/category-icon";
import { isRealDate } from "@/lib/csv";
import { parseCents } from "@/lib/money";
import type { ActionResult } from "@/components/client";
import { MAX_CENTS, UUID_RE } from "../settings/shared";

const owned = (householdId: string, id: string) => and(eq(goals.id, id), eq(goals.householdId, householdId));

/** Reads "account:<id>", "category:<id>" or blank, keeping only ids that belong to the household. */
async function readSource(ctx: AppContext, value: string) {
  const none = { accountId: null, categoryId: null };
  if (!value) return none;
  const [kind, id] = value.split(":");
  if (!id || !UUID_RE.test(id)) return null;
  if (kind === "account") {
    const [row] = await db
      .select({ type: accounts.type })
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.householdId, ctx.householdId)));
    return row && !isDebtType(row.type) ? { ...none, accountId: id } : null;
  }
  if (kind === "category") {
    const [row] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(and(eq(categories.id, id), eq(categories.householdId, ctx.householdId)));
    return row ? { ...none, categoryId: id } : null;
  }
  return null;
}

async function readForm(ctx: AppContext, formData: FormData) {
  const field = (name: string) => String(formData.get(name) ?? "").trim();
  const name = field("name").slice(0, 80);
  const icon = parseIcon(field("icon"));
  const targetCents = parseCents(field("target"));
  const targetDate = field("date") || null;
  const savedCents = field("saved") ? parseCents(field("saved")) : 0;
  if (!name) return { error: "Give this goal a name, like Emergency fund." };
  if (icon === undefined) return { error: "Use one emoji for the icon, like 🎯, or leave it blank." };
  if (targetCents === null || targetCents <= 0 || targetCents > MAX_CENTS) {
    return { error: "Enter how much you want to save, like 1000.00." };
  }
  if (targetDate && !isRealDate(targetDate)) return { error: "Choose a real date, or leave it blank." };
  if (savedCents === null || savedCents < 0 || savedCents > MAX_CENTS) {
    return { error: "Enter what you have saved so far, like 250.00, or leave it blank." };
  }
  const source = await readSource(ctx, field("source"));
  if (!source) return { error: "Choose where the savings are kept." };
  return { values: { name, icon, targetCents, targetDate, savedCents, ...source } };
}

export async function createGoal(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = await readForm(ctx, formData);
  if (!values) return { error };
  await db.insert(goals).values({ householdId: ctx.householdId, ...values });
  revalidatePath("/", "layout");
  redirect("/goals");
}

export async function updateGoal(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = await readForm(ctx, formData);
  if (!values) return { error };
  const rows = UUID_RE.test(id)
    ? await db.update(goals).set(values).where(owned(ctx.householdId, id)).returning({ id: goals.id })
    : [];
  if (!rows.length) return { error: "That goal no longer exists." };
  revalidatePath("/", "layout");
  redirect("/goals");
}

export async function deleteGoal(id: string): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  await db.delete(goals).where(owned(ctx.householdId, id));
  revalidatePath("/", "layout");
  redirect("/goals");
}
