import type { AccountType } from "@/db/schema";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Checking",
  savings: "Savings",
  cash: "Cash",
  credit: "Credit card",
  loan: "Loan",
};

/** Accounts that hold money you owe. Their balance is negative while you owe. */
export const isDebtType = (type: AccountType) => type === "credit" || type === "loan";
