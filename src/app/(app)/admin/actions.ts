"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { signupCodes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatCode, MAX_CODE_USES, newSignupCode } from "@/lib/signup-code";
import type { ActionResult } from "@/components/client";
import { UUID_RE } from "../settings/shared";

export async function createSignupCode(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireAdmin();
  const label = String(formData.get("label") ?? "").trim().slice(0, 80) || null;
  const usesText = String(formData.get("maxUses") ?? "").trim();
  const maxUses = /^\d{1,6}$/.test(usesText) ? Number(usesText) : 0;
  if (maxUses < 1 || maxUses > MAX_CODE_USES) {
    return { error: `Enter how many people can use it, from 1 to ${MAX_CODE_USES.toLocaleString("en-US")}.` };
  }
  const code = newSignupCode();
  await db.insert(signupCodes).values({ code, label, maxUses, createdBy: ctx.user.id });
  revalidatePath("/admin");
  return { ok: true, message: `Code ${formatCode(code)} is ready to share.` };
}

/** Turn a code off, or back on. A code that is used up stays used up. */
export async function setSignupCodeActive(id: string, active: boolean): Promise<void> {
  await requireAdmin();
  if (!UUID_RE.test(id)) return;
  await db.update(signupCodes).set({ active: active === true }).where(eq(signupCodes.id, id));
  revalidatePath("/admin");
}
