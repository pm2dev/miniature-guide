"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { accounts, bills, FREQUENCIES, type Frequency } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { fromUTC, isISODate, toUTC, type ISODate } from "@/lib/dates";
import { isDebtType } from "@/lib/account-types";
import { parseCents } from "@/lib/money";
import { resyncBill } from "@/lib/plan";
import type { ActionResult } from "@/components/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Largest value the integer cents column holds. */
const MAX_CENTS = 2_147_483_647;

const refresh = () => revalidatePath("/", "layout");

/** A real calendar date (rejects Feb 31) in a sensible range of years. */
function isRealDate(value: string): value is ISODate {
  return isISODate(value) && fromUTC(toUTC(value)) === value && value >= "2000-01-01" && value <= "2100-12-31";
}

/** Adds https:// when missing. Returns null for anything that is not a web address. */
function normalizeUrl(text: string): string | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
    const web = url.protocol === "http:" || url.protocol === "https:";
    return web && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

async function readBillForm(householdId: string, formData: FormData) {
  const text = (key: string) => String(formData.get(key) ?? "").trim();

  const name = text("name");
  if (!name) return { error: "Give it a name, like Rent or Netflix." };
  const kind = text("kind");
  if (kind !== "bill" && kind !== "subscription") return { error: "Choose whether this is a bill or a subscription." };
  const amountCents = parseCents(text("amount"));
  if (amountCents === null || amountCents <= 0 || amountCents > MAX_CENTS) {
    return { error: "Enter an amount greater than zero, like 15.99." };
  }
  const frequency = text("frequency") as Frequency;
  if (!FREQUENCIES.includes(frequency)) return { error: "Choose how often this is due." };
  const anchorDate = text("anchorDate");
  if (!isRealDate(anchorDate)) return { error: "Pick the first or next due date." };

  let secondDay: number | null = null;
  if (frequency === "semimonthly" && text("secondDay")) {
    secondDay = Number(text("secondDay"));
    if (!Number.isInteger(secondDay) || secondDay < 1 || secondDay > 31) {
      return { error: "The second day of the month needs to be a number from 1 to 31." };
    }
  }

  const endText = text("endDate");
  let endDate: ISODate | null = null;
  if (endText) {
    if (!isRealDate(endText)) return { error: "The end date is not a valid date." };
    if (endText < anchorDate) return { error: "The end date needs to be on or after the due date." };
    endDate = endText;
  }

  const urlText = text("url");
  const url = urlText ? normalizeUrl(urlText) : null;
  if (urlText && !url) return { error: "Enter a web address like netflix.com, or leave it blank." };

  const accountId = text("accountId") || null;
  const debtAccountId = text("debtAccountId") || null;
  const chosen = [accountId, debtAccountId].filter((id) => id !== null);
  if (chosen.length) {
    const found = chosen.every((id) => UUID.test(id))
      ? await db
          .select({ id: accounts.id, type: accounts.type })
          .from(accounts)
          .where(and(inArray(accounts.id, chosen), eq(accounts.householdId, householdId)))
      : [];
    if (!chosen.every((id) => found.some((a) => a.id === id))) {
      return { error: "That account no longer exists. Choose a different one." };
    }
    if (accountId === debtAccountId) return { error: "A debt cannot be paid from itself. Choose a different account." };
    if (debtAccountId && !found.some((a) => a.id === debtAccountId && isDebtType(a.type))) {
      return { error: "Choose a credit card or loan as the debt this pays down." };
    }
  }

  return {
    values: {
      name: name.slice(0, 80),
      kind: kind as "bill" | "subscription",
      amountCents,
      frequency,
      anchorDate,
      secondDay,
      endDate,
      autopay: formData.get("autopay") !== null,
      accountId,
      debtAccountId,
      url,
      notes: text("notes").slice(0, 2000) || null,
    },
  };
}

export async function createBill(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const { values, error } = await readBillForm(ctx.householdId, formData);
  if (!values) return { error };
  const [row] = await db
    .insert(bills)
    .values({ ...values, householdId: ctx.householdId })
    .returning({ id: bills.id });
  await resyncBill(ctx.householdId, row.id, ctx.today);
  refresh();
  redirect("/bills");
}

export async function updateBill(billId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  if (!UUID.test(billId)) return { error: "That bill no longer exists." };
  const { values, error } = await readBillForm(ctx.householdId, formData);
  if (!values) return { error };
  const updated = await db
    .update(bills)
    .set(values)
    .where(and(eq(bills.id, billId), eq(bills.householdId, ctx.householdId)))
    .returning({ id: bills.id });
  if (!updated.length) return { error: "That bill no longer exists." };
  await resyncBill(ctx.householdId, billId, ctx.today);
  refresh();
  return { ok: true, message: "Saved." };
}

/** Pause or resume. Usable as `action={setBillActive.bind(null, id, false)}`. */
export async function setBillActive(billId: string, active: boolean): Promise<void> {
  const ctx = await requireContext();
  if (!UUID.test(billId)) return;
  const updated = await db
    .update(bills)
    .set({ active: active === true })
    .where(and(eq(bills.id, billId), eq(bills.householdId, ctx.householdId)))
    .returning({ id: bills.id });
  if (!updated.length) return;
  await resyncBill(ctx.householdId, billId, ctx.today);
  refresh();
}

/** Deletes the bill and, through the foreign key, all of its due dates. */
export async function deleteBill(billId: string): Promise<void> {
  const ctx = await requireContext();
  if (UUID.test(billId)) {
    await db.delete(bills).where(and(eq(bills.id, billId), eq(bills.householdId, ctx.householdId)));
  }
  refresh();
  redirect("/bills");
}
