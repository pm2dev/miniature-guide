"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { incomeSources } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { isRealDate } from "@/lib/csv";
import { parseCents } from "@/lib/money";
import { resyncIncomeSource } from "@/lib/plan";
import type { ActionResult } from "@/components/client";
import { MAX_CENTS, UUID_RE } from "../shared";

const PAY_FREQUENCIES = ["weekly", "biweekly", "semimonthly", "monthly"] as const;

function readForm(formData: FormData) {
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const amountCents = parseCents(formData.get("amount"));
  const frequency = PAY_FREQUENCIES.find((f) => f === formData.get("frequency"));
  const anchorDate = formData.get("anchorDate");
  const secondDayText = String(formData.get("secondDay") ?? "").trim();
  if (!name) return { error: "Give this paycheck a name." };
  if (amountCents === null || amountCents <= 0 || amountCents > MAX_CENTS) {
    return { error: "Enter your take-home pay, like 2400.00." };
  }
  if (!frequency) return { error: "Choose how often you get paid." };
  if (typeof anchorDate !== "string" || !isRealDate(anchorDate)) return { error: "Pick the date of a payday on this schedule." };
  let secondDay: number | null = null;
  if (frequency === "semimonthly" && secondDayText) {
    secondDay = Number(secondDayText);
    if (!Number.isInteger(secondDay) || secondDay < 1 || secondDay > 31) {
      return { error: "The second payday must be a day of the month from 1 to 31." };
    }
  }
  return { values: { name, amountCents, frequency, anchorDate, secondDay } };
}

const owned = (householdId: string, id: string) =>
  and(eq(incomeSources.id, id), eq(incomeSources.householdId, householdId));

export async function createIncome(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  const [row] = await db
    .insert(incomeSources)
    .values({ householdId: ctx.householdId, ...values })
    .returning({ id: incomeSources.id });
  await resyncIncomeSource(ctx.householdId, row.id, ctx.today);
  revalidatePath("/", "layout");
  redirect("/settings/income");
}

export async function updateIncome(id: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = readForm(formData);
  if (!values) return { error };
  const rows = UUID_RE.test(id)
    ? await db
        .update(incomeSources)
        .set({ ...values, active: formData.get("active") === "on" })
        .where(owned(ctx.householdId, id))
        .returning({ id: incomeSources.id })
    : [];
  if (!rows.length) return { error: "That paycheck no longer exists." };
  await resyncIncomeSource(ctx.householdId, id, ctx.today);
  revalidatePath("/", "layout");
  redirect("/settings/income");
}

export async function deleteIncome(id: string): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(id)) return;
  // Pausing first lets the resync clear this schedule's untouched future paydays.
  const rows = await db
    .update(incomeSources)
    .set({ active: false })
    .where(owned(ctx.householdId, id))
    .returning({ id: incomeSources.id });
  if (rows.length) {
    await resyncIncomeSource(ctx.householdId, id, ctx.today);
    await db.delete(incomeSources).where(owned(ctx.householdId, id));
  }
  revalidatePath("/", "layout");
  redirect("/settings/income");
}
