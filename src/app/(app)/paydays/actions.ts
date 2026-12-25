"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { allocations, billOccurrences, categories, incomeSources, paydays, FREQUENCIES } from "@/db/schema";
import { syncDebtPayment } from "@/lib/accounts";
import { requireContext } from "@/lib/auth";
import { isRealDate } from "@/lib/csv";
import { parseCents } from "@/lib/money";
import { syncSchedule } from "@/lib/plan";
import type { ActionResult } from "@/components/client";
import { MAX_CENTS, UUID_RE } from "../settings/shared";

/** Everything in the app derives from the plan, so refresh it all. */
const refresh = () => revalidatePath("/", "layout");

const PAY_FREQUENCIES = ["weekly", "biweekly", "semimonthly", "monthly"] as const;

/** First-run: record the paycheck schedule. */
export async function createFirstPaycheck(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const name = String(formData.get("name") ?? "").trim() || "Paycheck";
  const amountCents = parseCents(formData.get("amount"));
  const frequency = String(formData.get("frequency")) as (typeof FREQUENCIES)[number];
  const anchorDate = formData.get("anchorDate");
  if (amountCents === null || amountCents <= 0 || amountCents > MAX_CENTS) return { error: "Enter your take-home pay, like 2400.00." };
  if (!(PAY_FREQUENCIES as readonly string[]).includes(frequency)) return { error: "Choose how often you get paid." };
  if (typeof anchorDate !== "string" || !isRealDate(anchorDate)) return { error: "Pick the date of your next payday." };
  const secondDayRaw = Number(formData.get("secondDay"));
  const secondDay =
    frequency === "semimonthly" && Number.isInteger(secondDayRaw) && secondDayRaw >= 1 && secondDayRaw <= 31
      ? secondDayRaw
      : null;
  await db
    .insert(incomeSources)
    .values({ householdId: ctx.householdId, name: name.slice(0, 80), amountCents, frequency, anchorDate, secondDay });
  await syncSchedule(ctx.householdId, ctx.today);
  refresh();
  redirect("/");
}

/** Add a one-off payday (bonus, tax refund, side job). */
export async function addPayday(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const name = String(formData.get("name") ?? "").trim();
  const amountCents = parseCents(formData.get("amount"));
  const date = formData.get("date");
  if (!name) return { error: "Give this payday a name, like Bonus." };
  if (amountCents === null || amountCents <= 0 || amountCents > MAX_CENTS) return { error: "Enter the amount, like 500.00." };
  if (typeof date !== "string" || !isRealDate(date)) return { error: "Pick a date." };
  const [row] = await db
    .insert(paydays)
    .values({ householdId: ctx.householdId, name: name.slice(0, 80), date, amountCents, amountOverridden: true })
    .returning({ id: paydays.id });
  refresh();
  redirect(`/paydays/${row.id}`);
}

/** Delete a one-off payday. Scheduled paydays come back on their own, so they cannot be deleted here. */
export async function deletePayday(paydayId: string): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(paydayId)) return;
  await db
    .delete(paydays)
    .where(and(eq(paydays.id, paydayId), eq(paydays.householdId, ctx.householdId), isNull(paydays.incomeSourceId)));
  refresh();
  redirect("/paydays");
}

export async function updatePaydayAmount(
  paydayId: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireContext();
  if (!UUID_RE.test(paydayId)) return { error: "That payday no longer exists." };
  const amountCents = parseCents(formData.get("amount"));
  if (amountCents === null || amountCents < 0 || amountCents > MAX_CENTS) return { error: "Enter the amount you were paid, like 2400.00." };
  await db
    .update(paydays)
    .set({ amountCents, amountOverridden: true })
    .where(and(eq(paydays.id, paydayId), eq(paydays.householdId, ctx.householdId)));
  refresh();
  return { ok: true };
}

/**
 * Saves the "other jobs" for a payday. Reads one field per category named
 * `alloc_<categoryId>`; blank or zero removes that job.
 */
export async function saveAllocations(
  paydayId: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireContext();
  if (!UUID_RE.test(paydayId)) return { error: "That payday no longer exists." };
  const [payday] = await db
    .select({ id: paydays.id })
    .from(paydays)
    .where(and(eq(paydays.id, paydayId), eq(paydays.householdId, ctx.householdId)));
  if (!payday) return { error: "That payday no longer exists." };
  const cats = await db
    .select({ id: categories.id, name: categories.name })
    .from(categories)
    .where(eq(categories.householdId, ctx.householdId));

  const values: { categoryId: string; amountCents: number }[] = [];
  for (const cat of cats) {
    const raw = formData.get(`alloc_${cat.id}`);
    if (raw === null) continue; // field not on the form: leave as is
    const text = String(raw).trim();
    const cents = text === "" ? 0 : parseCents(text);
    if (cents === null || cents < 0 || cents > MAX_CENTS) return { error: `The amount for ${cat.name} is not a valid dollar amount.` };
    values.push({ categoryId: cat.id, amountCents: cents });
  }

  await db.transaction(async (tx) => {
    for (const v of values) {
      if (v.amountCents === 0) {
        await tx
          .delete(allocations)
          .where(and(eq(allocations.paydayId, paydayId), eq(allocations.categoryId, v.categoryId)));
      } else {
        await tx
          .insert(allocations)
          .values({ householdId: ctx.householdId, paydayId, ...v })
          .onConflictDoUpdate({
            target: [allocations.paydayId, allocations.categoryId],
            set: { amountCents: v.amountCents },
          });
      }
    }
  });
  refresh();
  return { ok: true, message: "Plan saved." };
}

/** Mark one due date of a bill paid, unpaid ("due") or skipped. Usable as `action={fn.bind(null, id, "paid")}`. */
export async function setOccurrenceStatus(occurrenceId: string, status: "due" | "paid" | "skipped"): Promise<void> {
  const ctx = await requireContext();
  // The browser sends both values, so the type alone does not guarantee them.
  if (!UUID_RE.test(occurrenceId) || !["due", "paid", "skipped"].includes(status)) return;
  await db.transaction(async (tx) => {
    await tx
      .update(billOccurrences)
      .set({ status, paidOn: status === "paid" ? ctx.today : null })
      .where(and(eq(billOccurrences.id, occurrenceId), eq(billOccurrences.householdId, ctx.householdId)));
    await syncDebtPayment(tx, ctx.householdId, occurrenceId);
  });
  refresh();
}

/** Change the amount of one due date only (for bills that vary, like electric). */
export async function updateOccurrenceAmount(
  occurrenceId: string,
  _prev: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const ctx = await requireContext();
  if (!UUID_RE.test(occurrenceId)) return { error: "That bill no longer exists." };
  const amountCents = parseCents(formData.get("amount"));
  if (amountCents === null || amountCents < 0 || amountCents > MAX_CENTS) return { error: "Enter an amount, like 84.12." };
  await db.transaction(async (tx) => {
    await tx
      .update(billOccurrences)
      .set({ amountCents, amountOverridden: true })
      .where(and(eq(billOccurrences.id, occurrenceId), eq(billOccurrences.householdId, ctx.householdId)));
    await syncDebtPayment(tx, ctx.householdId, occurrenceId);
  });
  refresh();
  return { ok: true };
}

/** Pay a bill from a different payday. Field `paydayId`; "auto" returns it to the default payday. */
export async function moveOccurrence(occurrenceId: string, formData: FormData): Promise<void> {
  const ctx = await requireContext();
  if (!UUID_RE.test(occurrenceId)) return;
  const target = String(formData.get("paydayId") ?? "auto");
  let paydayId: string | null = null;
  if (target !== "auto") {
    if (!UUID_RE.test(target)) return;
    const [payday] = await db
      .select({ id: paydays.id })
      .from(paydays)
      .where(and(eq(paydays.id, target), eq(paydays.householdId, ctx.householdId)));
    if (!payday) return;
    paydayId = payday.id;
  }
  await db
    .update(billOccurrences)
    .set({ paydayId })
    .where(and(eq(billOccurrences.id, occurrenceId), eq(billOccurrences.householdId, ctx.householdId)));
  refresh();
}
