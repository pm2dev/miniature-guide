"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { DEBT_STRATEGIES, households } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { parseCents } from "@/lib/money";
import type { ActionResult } from "@/components/client";
import { MAX_CENTS } from "../settings/shared";

export async function saveDebtPlan(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const debtStrategy = DEBT_STRATEGIES.find((s) => s === formData.get("strategy"));
  if (!debtStrategy) return { error: "Choose which debt to pay first." };
  const text = String(formData.get("extra") ?? "").trim();
  const debtExtraCents = text ? parseCents(text) : 0;
  if (debtExtraCents === null || debtExtraCents < 0 || debtExtraCents > MAX_CENTS) {
    return { error: "Enter the extra amount, like 100.00, or leave it blank." };
  }
  await db.update(households).set({ debtStrategy, debtExtraCents }).where(eq(households.id, ctx.householdId));
  revalidatePath("/", "layout");
  return { ok: true, message: "Plan updated." };
}
