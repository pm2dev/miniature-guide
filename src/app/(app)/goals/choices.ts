import "server-only";
import { isDebtType } from "@/lib/account-types";
import { getAccounts } from "@/lib/accounts";
import { getChoices } from "../transactions/data";

/** Accounts and categories a goal can count, plus archived ones it already uses. */
export async function getGoalChoices(householdId: string, using: (string | null)[] = []) {
  const [accounts, { categories }] = await Promise.all([getAccounts(householdId), getChoices(householdId)]);
  const keep = (row: { id: string; archived: boolean }) => !row.archived || using.includes(row.id);
  const pick = ({ id, name }: { id: string; name: string }) => ({ id, name });
  return {
    accounts: accounts.filter((a) => !isDebtType(a.type) && keep(a)).map(pick),
    categories: categories.filter(keep).map(pick),
  };
}
