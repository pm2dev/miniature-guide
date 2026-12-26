import type { AccountType } from "@/db/schema";

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: "Checking",
  savings: "Savings",
  cash: "Cash",
  investment: "Investment or retirement",
  property: "Home, car or other property",
  credit: "Credit card",
  loan: "Loan",
};

/** Accounts that hold money you owe. Their balance is negative while you owe. */
export const isDebtType = (type: AccountType) => type === "credit" || type === "loan";

/** How accounts are grouped on the Accounts page. */
export const ACCOUNT_GROUPS: { title: string; types: AccountType[]; debt: boolean; color: string }[] = [
  { title: "Cash", types: ["checking", "savings", "cash"], debt: false, color: "var(--color-chart-1)" },
  { title: "Investments", types: ["investment"], debt: false, color: "var(--color-chart-2)" },
  { title: "Property", types: ["property"], debt: false, color: "var(--color-chart-3)" },
  { title: "Credit cards", types: ["credit"], debt: true, color: "var(--color-chart-1)" },
  { title: "Loans", types: ["loan"], debt: true, color: "var(--color-chart-2)" },
];
