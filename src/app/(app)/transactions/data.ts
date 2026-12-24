import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { accounts, categories } from "@/db/schema";

/** All of the household's accounts and categories, including archived ones. */
export async function getChoices(householdId: string) {
  const [accountRows, categoryRows] = await Promise.all([
    db
      .select({ id: accounts.id, name: accounts.name, archived: accounts.archived })
      .from(accounts)
      .where(eq(accounts.householdId, householdId))
      .orderBy(asc(accounts.name)),
    db
      .select({
        id: categories.id,
        name: categories.name,
        groupName: categories.groupName,
        archived: categories.archived,
      })
      .from(categories)
      .where(eq(categories.householdId, householdId))
      .orderBy(asc(categories.sortOrder), asc(categories.name)),
  ]);
  return { accounts: accountRows, categories: categoryRows };
}
