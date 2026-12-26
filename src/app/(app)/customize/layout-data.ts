import "server-only";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships } from "@/db/schema";
import { requireContext } from "@/lib/auth";
import { readLayout, type WidgetSetting } from "@/lib/dashboard";

/** Each person has their own layout, even in a shared household. */
export async function loadLayout(): Promise<WidgetSetting[]> {
  const ctx = await requireContext();
  const [row] = await db
    .select({ dashboard: memberships.dashboard })
    .from(memberships)
    .where(and(eq(memberships.userId, ctx.user.id), eq(memberships.householdId, ctx.householdId)));
  return readLayout(row?.dashboard);
}
