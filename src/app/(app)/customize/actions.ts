"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { moveWidget, type WidgetSetting } from "@/lib/dashboard";
import { loadLayout } from "./layout-data";

async function save(dashboard: WidgetSetting[] | null) {
  const ctx = await requireContext();
  await db
    .update(memberships)
    .set({ dashboard })
    .where(and(eq(memberships.userId, ctx.user.id), eq(memberships.householdId, ctx.householdId)));
  revalidatePath("/", "layout");
}

export async function shiftWidget(id: string, by: number): Promise<void> {
  await save(moveWidget(await loadLayout(), id, by < 0 ? -1 : 1));
}

export async function toggleWidget(id: string): Promise<void> {
  await save((await loadLayout()).map((w) => (w.id === id ? { ...w, hidden: !w.hidden } : w)));
}

export async function resetLayout(): Promise<void> {
  await save(null);
  redirect("/customize");
}
