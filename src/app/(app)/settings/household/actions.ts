"use server";

import { createHouseholdFor } from "@/lib/household";

import { revalidatePath } from "next/cache";
import { and, eq, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { households, invites, memberships, users } from "@/db/schema";
import { newToken, requireContext } from "@/lib/auth";
import type { ActionResult } from "@/components/client";
import { UUID_RE } from "../shared";

const INVITE_DAYS = 7;

export async function updateHousehold(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await requireContext();
  const name = String(formData.get("name") ?? "").trim().slice(0, 80);
  const timezone = String(formData.get("timezone") ?? "").trim();
  if (!name) return { error: "Give your household a name." };
  try {
    if (!timezone) throw new Error("missing");
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
  } catch {
    return { error: "Choose a timezone from the list." };
  }
  await db.update(households).set({ name, timezone }).where(eq(households.id, ctx.householdId));
  revalidatePath("/", "layout");
  return { ok: true, message: "Household saved." };
}

export async function createInvite(): Promise<ActionResult> {
  const ctx = await requireContext();
  if (ctx.role !== "owner") return { error: "Only an owner can invite people." };
  await db.insert(invites).values({
    householdId: ctx.householdId,
    token: newToken(24),
    createdBy: ctx.user.id,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Invite link created. Copy it below and send it." };
}

export async function revokeInvite(inviteId: string): Promise<void> {
  const ctx = await requireContext();
  if (ctx.role !== "owner" || !UUID_RE.test(inviteId)) return;
  await db
    .delete(invites)
    .where(and(eq(invites.id, inviteId), eq(invites.householdId, ctx.householdId), isNull(invites.acceptedAt)));
  revalidatePath("/", "layout");
}

export async function removeMember(membershipId: string): Promise<void> {
  const ctx = await requireContext();
  if (ctx.role !== "owner" || !UUID_RE.test(membershipId)) return;
  await db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(memberships)
      .where(
        and(
          eq(memberships.id, membershipId),
          eq(memberships.householdId, ctx.householdId),
          ne(memberships.userId, ctx.user.id),
        ),
      )
      .returning({ userId: memberships.userId });
    if (!removed) return;
    // Give the removed person their own empty budget so they can still sign in.
    const others = await tx.select({ id: memberships.id }).from(memberships).where(eq(memberships.userId, removed.userId));
    if (others.length === 0) {
      const [user] = await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, removed.userId));
      if (user) await createHouseholdFor(tx, user, ctx.household.timezone);
    }
  });
  revalidatePath("/", "layout");
}
