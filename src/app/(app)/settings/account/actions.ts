"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { destroyOtherSessions, requireContext } from "@/lib/auth";
import { passwordProblem } from "@/lib/password";
import { allowTry, TOO_MANY } from "@/lib/rate-limit";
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
  const problem = passwordProblem(next);
  if (problem) return { error: problem };
  if (!(await allowTry(`password:${ctx.user.id}`, 10, 15))) return { error: TOO_MANY };
  const [user] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, ctx.user.id));
  if (!user || !(await bcrypt.compare(current, user.hash))) return { error: "Your current password is not right." };
  const passwordHash = await bcrypt.hash(next, 11);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash }).where(eq(users.id, ctx.user.id));
    await destroyOtherSessions(tx, ctx.user.id);
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Password changed. Your other devices have been signed out." };
}
