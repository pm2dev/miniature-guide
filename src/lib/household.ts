import "server-only";
import { db } from "@/db";
import { categories, households, memberships } from "@/db/schema";

const DEFAULT_CATEGORIES: [group: string, names: string[]][] = [
  ["Everyday", ["Groceries", "Gas", "Dining out", "Household", "Fun money"]],
  ["Saving", ["Emergency fund", "Vacation", "Extra debt payment"]],
];

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Creates a household owned by the user, with starter spending categories. */
export async function createHouseholdFor(
  tx: Tx,
  user: { id: string; name: string },
  timezone?: string,
): Promise<string> {
  const [household] = await tx
    .insert(households)
    .values({ name: `${user.name.split(" ")[0]}'s budget`, timezone })
    .returning({ id: households.id });
  await tx.insert(memberships).values({ userId: user.id, householdId: household.id, role: "owner" });
  let sortOrder = 0;
  await tx.insert(categories).values(
    DEFAULT_CATEGORIES.flatMap(([groupName, names]) =>
      names.map((n) => ({ householdId: household.id, name: n, groupName, sortOrder: sortOrder++ })),
    ),
  );
  return household.id;
}
