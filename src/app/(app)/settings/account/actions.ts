"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import type { ActionResult } from "@/components/client";

export async function updateName(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Enter your name." };
  if (name.length > 80) return { error: "Keep your name to 80 characters or fewer." };
  await db.update(users).set({ name }).where(eq(users.id, ctx.user.id));
  revalidatePath("/", "layout");
  return { ok: true, message: "Name saved." };
}

export async function changePassword(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  if (!current) return { error: "Enter your current password." };
  if (next.length < 8) return { error: "Use at least 8 characters for your new password." };
  if (next.length > 200) return { error: "Keep your new password to 200 characters or fewer." };
  const [user] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, ctx.user.id));
  if (!user || !(await bcrypt.compare(current, user.hash))) return { error: "Your current password is not right." };
  await db
    .update(users)
    .set({ passwordHash: await bcrypt.hash(next, 11) })
    .where(eq(users.id, ctx.user.id));
  revalidatePath("/", "layout");
  return { ok: true, message: "Password changed." };
}
