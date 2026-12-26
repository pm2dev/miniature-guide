import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { goals, incomeSources } from "@/db/schema";
import { getAccounts, type AccountWithBalance } from "./accounts";
import { iconFor } from "./category-icon";
import type { ISODate } from "./dates";
import { getEnvelopes, type Envelope } from "./envelopes";
import { goalPercent, perPayday } from "./goal-math";

export interface Goal {
  id: string;
  name: string;
  icon: string;
  targetCents: number;
  targetDate: ISODate | null;
  savedCents: number;
  percent: number;
  /** The account or category the saved amount comes from. */
  source: { kind: "account" | "category"; name: string } | null;
  /** What to set aside each payday to make the date. */
  pace: { cents: number; paydays: number } | null;
}

/** The household's goals, soonest target date first, with what is saved toward each. */
export async function getGoals(
  householdId: string,
  today: ISODate,
  loaded: { accounts?: AccountWithBalance[]; envelopes?: Envelope[] } = {},
): Promise<Goal[]> {
  const rows = await db
    .select()
    .from(goals)
    .where(eq(goals.householdId, householdId))
    .orderBy(asc(goals.targetDate), asc(goals.createdAt));
  if (!rows.length) return [];
  const [accounts, envelopes, sources] = await Promise.all([
    loaded.accounts ?? getAccounts(householdId),
    loaded.envelopes ?? getEnvelopes(householdId, today, today),
    db
      .select()
      .from(incomeSources)
      .where(and(eq(incomeSources.householdId, householdId), eq(incomeSources.active, true))),
  ]);
  return rows.map((g) => {
    const account = accounts.find((a) => a.id === g.accountId);
    const envelope = envelopes.find((e) => e.id === g.categoryId);
    const savedCents = account?.balanceCents ?? envelope?.availableCents ?? g.savedCents;
    return {
      id: g.id,
      name: g.name,
      icon: iconFor(g.name, g.icon, "🎯"),
      targetCents: g.targetCents,
      targetDate: g.targetDate,
      savedCents,
      percent: goalPercent(savedCents, g.targetCents),
      source: account
        ? { kind: "account", name: account.name }
        : envelope
          ? { kind: "category", name: envelope.name }
          : null,
      pace: perPayday({ targetCents: g.targetCents, savedCents, targetDate: g.targetDate }, sources, today),
    };
  });
}
