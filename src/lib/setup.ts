import "server-only";
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import { db } from "@/db";
import { accounts, allocations, bills, incomeSources, paydays, transactions } from "@/db/schema";
import type { ISODate } from "./dates";

/** Set when someone hides the get-started card on the dashboard. */
export const HIDE_SETUP_COOKIE = "payday_setup_hidden";

export interface SetupStep {
  id: "paycheck" | "bills" | "plan" | "account" | "transactions";
  title: string;
  text: string;
  href: string;
  action: string;
  done: boolean;
  /** Needed before the plan means anything. The rest is for tracking spending. */
  essential: boolean;
}

/** The get-started steps, ticked off from what the household has already entered. */
export async function getSetupSteps(householdId: string, today: ISODate): Promise<SetupStep[]> {
  const [income, bill, allocation, account, transaction, upcoming] = await Promise.all([
    db.select({ id: incomeSources.id }).from(incomeSources).where(eq(incomeSources.householdId, householdId)).limit(1),
    db.select({ id: bills.id }).from(bills).where(eq(bills.householdId, householdId)).limit(1),
    db.select({ id: allocations.id }).from(allocations).where(eq(allocations.householdId, householdId)).limit(1),
    db.select({ id: accounts.id }).from(accounts).where(eq(accounts.householdId, householdId)).limit(1),
    // Transfers and debt payments are not spending.
    db
      .select({ id: transactions.id })
      .from(transactions)
      .where(and(eq(transactions.householdId, householdId), isNull(transactions.transferId)))
      .limit(1),
    db
      .select({ id: paydays.id })
      .from(paydays)
      .where(and(eq(paydays.householdId, householdId), gte(paydays.date, today)))
      .orderBy(asc(paydays.date))
      .limit(1),
  ]);

  return [
    {
      id: "paycheck",
      title: "Set up your paycheck",
      text: "Enter your take-home pay, how often you are paid and your next payday.",
      // /welcome adds a paycheck every time, so only send people there for the first one.
      href: income.length ? "/settings/income" : "/welcome",
      action: "Set up paycheck",
      done: income.length > 0,
      essential: true,
    },
    {
      id: "bills",
      title: "Add your bills and subscriptions",
      text: "Start with the big ones: rent or mortgage, utilities, insurance, car. Add the small ones later.",
      href: "/bills/new",
      action: "Add a bill",
      done: bill.length > 0,
      essential: true,
    },
    {
      id: "plan",
      title: "Plan your next payday",
      text: "Give what is left after bills a job, such as groceries, gas or savings, then tap Save plan.",
      href: upcoming.length ? `/paydays/${upcoming[0].id}` : "/paydays",
      action: "Plan a payday",
      done: allocation.length > 0,
      essential: true,
    },
    {
      id: "account",
      title: "Add an account",
      text: "Add your checking account, and any cards or loans you owe on. Transactions need an account to belong to.",
      href: "/accounts/new",
      action: "Add an account",
      done: account.length > 0,
      essential: false,
    },
    {
      id: "transactions",
      title: "Record your spending",
      text: "Type in a purchase, or upload a CSV file from your bank to add many at once.",
      href: "/transactions",
      action: "Add transactions",
      done: transaction.length > 0,
      essential: false,
    },
  ];
}
