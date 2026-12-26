"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { categories } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { parseIcon } from "@/lib/category-icon";
import { parseCents } from "@/lib/money";
import type { ActionResult } from "@/components/client";
import { MAX_CENTS, UUID_RE } from "../shared";

function readForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const groupName = String(formData.get("groupName") ?? "").trim().slice(0, 60) || "Everyday";
  const usualText = String(formData.get("usual") ?? "").trim();
  const defaultPerPaydayCents = usualText ? parseCents(usualText) : 0;
  const icon = parseIcon(formData.get("icon"));
  if (!name) return { error: "Give this category a name, like Groceries." };
  if (icon === undefined) return { error: "Use one emoji for the icon, like 🛒, or leave it blank." };
  if (defaultPerPaydayCents === null || defaultPerPaydayCents < 0 || defaultPerPaydayCents > MAX_CENTS) {
    return { error: "Enter the usual amount, like 150.00, or leave it blank." };
  }
  return { values: { name, icon, groupName, defaultPerPaydayCents } };
}

const owned = (householdId: string, id: string) =>
  and(eq(categories.id, id), eq(categories.householdId, householdId));

export async function createCategory(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${categories.sortOrder}), -1)`.mapWith(Number) })
    .from(categories)
    .where(eq(categories.householdId, ctx.householdId));
  await db.insert(categories).values({ householdId: ctx.householdId, ...values, sortOrder: max + 1 });
  revalidatePath("/", "layout");
  redirect("/settings/categories");
}

export async function updateCategory(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  const rows = UUID_RE.test(id)
    ? await db.update(categories).set(values).where(owned(ctx.householdId, id)).returning({ id: categories.id })
    : [];
  if (!rows.length) return { error: "That category no longer exists." };
  revalidatePath("/", "layout");
  redirect("/settings/categories");
}

export async function setCategoryArchived(id: string, archived: boolean): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  await db.update(categories).set({ archived }).where(owned(ctx.householdId, id));
  revalidatePath("/", "layout");
  redirect("/settings/categories");
}

export async function deleteCategory(id: string): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  await db.delete(categories).where(owned(ctx.householdId, id));
  revalidatePath("/", "layout");
  redirect("/settings/categories");
}
