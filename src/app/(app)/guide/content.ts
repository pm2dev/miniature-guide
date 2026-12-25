/**
 * The words in the get started guide. When a screen changes, update its topic
 * here; to cover a new feature, add a topic.
 */

export interface GuideTopic {
  id: string;
  title: string;
  /** Numbered steps, or short facts when `list` is "facts". */
  points: string[];
  list?: "steps" | "facts";
  link: { href: string; label: string };
}

export const ROUTINE: { when: string; text: string }[] = [
  {
    when: "Before payday",
    text: "Open the payday, check the bills on it, and give the rest a job until Left to assign reaches $0.",
  },
  {
    when: "On payday",
    text: "If you were paid a different amount, correct it on the plan. Then pay the bills and tap the circle beside each one.",
  },
  {
    when: "Once a week",
    text: "Add or upload your transactions, give each one a category, and look at Budget to see what is left.",
  },
];

export const TOPICS: GuideTopic[] = [
  {
    id: "paydays",
    title: "Plan a payday",
    points: [
      "Open Paydays and tap the one you want to plan.",
      "Check Bills from this paycheck. These come due between this payday and the next.",
      "Under Everything else, type an amount beside each category. Left to assign updates as you type.",
      "Stop when it reaches $0, then tap Save plan. If it says Over by, lower an amount or move a bill.",
    ],
    link: { href: "/paydays", label: "Go to Paydays" },
  },
  {
    id: "adjust-bill",
    title: "Move, change or skip one bill",
    points: [
      "Open the payday and tap the bill's name to see its options.",
      "Change Amount this time when a bill varies, like electric. Other months stay the same.",
      "Use Pay from a different payday to move it to a paycheck with more room.",
      "Tap Skip this time if you do not owe it. To bring it back, open the bill from Recurring and tap Unskip.",
    ],
    link: { href: "/paydays", label: "Go to Paydays" },
  },
  {
    id: "bills",
    title: "Keep bills and subscriptions up to date",
    list: "facts",
    points: [
      "Tap the circle beside a bill once it is paid. Tap it again to undo.",
      "Autopay is only a label. Payday does not see your bank, so still tick autopay bills off.",
      "Pause a bill to stop new due dates. Deleting it also removes its payment history.",
      "Recurring shows each month on a calendar, with what is paid and what is left to pay.",
      "Tap All bills to see everything you pay, with the cost per month and per year.",
    ],
    link: { href: "/bills", label: "Go to Recurring" },
  },
  {
    id: "spending",
    title: "See what you have left to spend",
    list: "facts",
    points: [
      "Budget shows one month at a time: your income, the bills it pays, and each category.",
      "Available is what you assigned to a category minus what you spent since the first payday you planned.",
      "Money you assign becomes available once that payday arrives, not before.",
      "Spending counts only when the transaction has a category.",
      "Money you do not spend stays in the category and adds up.",
    ],
    link: { href: "/budget", label: "Go to Budget" },
  },
  {
    id: "transactions",
    title: "Add transactions from your bank",
    points: [
      "Download a CSV file from your bank or card website.",
      "In Transactions, tap Upload CSV, then choose the account and the file.",
      "Check the preview. If purchases are not negative, tick Purchases show as positive numbers in this file.",
      "Import, then open anything marked Uncategorised and give it a category. Payday remembers it for that payee on your next upload.",
    ],
    link: { href: "/transactions/import", label: "Upload a CSV" },
  },
  {
    id: "link-bill",
    title: "Match a transaction to a bill",
    points: [
      "Add or upload the transaction first, then tap it in Transactions.",
      "Under This paid a bill, choose the bill.",
      "Save. The bill is marked paid on the date of the transaction.",
    ],
    link: { href: "/transactions", label: "Go to Transactions" },
  },
  {
    id: "accounts",
    title: "Set up and track your accounts",
    points: [
      "Open Accounts, then tap Add account. On a phone, Accounts is under More.",
      "Add each place you keep money, each card or loan you owe on, and investments or property if you want them in your net worth.",
      "Enter today's balance. Older transactions you upload later will not change it.",
      "To move money between two accounts, tap Move money. It does not count as spending.",
      "If a balance does not match your bank, open the account and enter the right one under Update balance.",
    ],
    link: { href: "/accounts", label: "Go to Accounts" },
  },
  {
    id: "debt",
    title: "Pay down debt",
    points: [
      "Add each card and loan with what you owe, its interest rate and its monthly payment.",
      "Open the debt and tap Add its payment as a bill. Marking that bill paid then lowers what you owe.",
      "For any other payment, open the debt and tap Record a payment.",
      "In Debt payoff, choose which debt to pay first and enter anything extra you can pay each month to see your debt-free date.",
      "Interest is not added for you. When a new statement comes, open the debt and enter what you owe under Update balance.",
    ],
    link: { href: "/debt", label: "Go to Debt payoff" },
  },
  {
    id: "goals",
    title: "Save for a goal",
    points: [
      "Open Goals and tap Add a goal. Enter how much you want and by when.",
      "Choose where the savings are kept: a budget category, an account, or type it in yourself.",
      "With a date set, the goal shows how much to set aside each payday to make it.",
      "If it uses a category, assign money to that category when you plan a payday and the goal moves.",
    ],
    link: { href: "/goals", label: "Go to Goals" },
  },
  {
    id: "cash-flow",
    title: "See where your money goes",
    list: "facts",
    points: [
      "Cash flow compares what came in with what went out, by month, quarter or year. Tap a bar to open it.",
      "It is worked out from your transactions, so a bill you only ticked off is not in it.",
      "Moving money between accounts and paying a credit card are left out. The card's purchases count instead.",
      "Tap a category to see the transactions behind it.",
    ],
    link: { href: "/cash-flow", label: "Go to Cash flow" },
  },
  {
    id: "dashboard",
    title: "Arrange your dashboard",
    points: [
      "On the Dashboard, tap Customize.",
      "Use the switches to show or hide a card, and the arrows to move it.",
      "Tap Done. If you share a household, only your own dashboard changes.",
    ],
    link: { href: "/customize", label: "Customize" },
  },
  {
    id: "income",
    title: "Handle a raise, a bonus or a second job",
    list: "facts",
    points: [
      "For a raise or a new schedule, edit the paycheck in Settings. Paydays you have already planned keep their old amount.",
      "For a second job or a partner's pay, add another paycheck in Settings.",
      "For a bonus or refund, use Add a one-off payday at the bottom of Paydays.",
      "If just one paycheck was different, open that payday and tap Paid a different amount this time?",
    ],
    link: { href: "/settings/income", label: "Go to Paychecks" },
  },
  {
    id: "categories",
    title: "Make the categories your own",
    list: "facts",
    points: [
      "Add, rename or archive categories in Settings, and give each one an emoji.",
      "Set a usual amount for a category, and Fill in my usual amounts will enter it for you on each payday.",
    ],
    link: { href: "/settings/categories", label: "Go to Spending categories" },
  },
  {
    id: "sharing",
    title: "Share the budget with a partner",
    points: [
      "In Settings, open Household and sharing.",
      "Tap Create invite link and send it to them. It works for 7 days.",
      "They sign up with that link and see the same budget as you.",
    ],
    link: { href: "/settings/household", label: "Go to Household and sharing" },
  },
];
