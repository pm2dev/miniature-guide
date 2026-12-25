import {
  jsonb,
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

/**
 * Conventions
 * - Money is stored as integer cents. Never use floats for money.
 * - Calendar dates (due dates, paydays, transaction dates) are Postgres `date`
 *   columns read as "YYYY-MM-DD" strings. See src/lib/dates.ts.
 * - Every budgeting row carries householdId. Every query MUST filter by the
 *   caller's householdId (see requireContext in src/lib/auth.ts).
 */

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const householdId = () =>
  uuid("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" });

export const FREQUENCIES = [
  "once",
  "weekly",
  "biweekly",
  "semimonthly",
  "monthly",
  "quarterly",
  "semiannual",
  "yearly",
] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export const ACCOUNT_TYPES = ["checking", "savings", "cash", "investment", "property", "credit", "loan"] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** Which debt gets the extra money first: smallest balance, or highest interest rate. */
export const DEBT_STRATEGIES = ["snowball", "avalanche"] as const;
export type DebtStrategy = (typeof DEBT_STRATEGIES)[number];

// ── Identity ────────────────────────────────────────────────────────────────

export const users = pgTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** sha256 of the cookie token, so a database leak does not leak sessions. */
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const households = pgTable("households", {
  id: id(),
  name: text("name").notNull(),
  /** IANA timezone, used to decide what "today" is. */
  timezone: text("timezone").notNull().default("America/New_York"),
  debtStrategy: text("debt_strategy", { enum: DEBT_STRATEGIES }).notNull().default("snowball"),
  /** Paid toward debt each month on top of the regular payments. */
  debtExtraCents: integer("debt_extra_cents").notNull().default(0),
  createdAt: createdAt(),
});

export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    householdId: householdId(),
    role: text("role", { enum: ["owner", "member"] }).notNull().default("member"),
    /** This person's dashboard: widget order and which are hidden. Null is the default. See src/lib/dashboard.ts. */
    dashboard: jsonb("dashboard").$type<{ id: string; hidden: boolean }[]>(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("memberships_user_household_idx").on(t.userId, t.householdId)],
);

export const invites = pgTable("invites", {
  id: id(),
  householdId: householdId(),
  token: text("token").notNull().unique(),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  acceptedBy: uuid("accepted_by").references(() => users.id, { onDelete: "set null" }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/** Lets people create an account. Made by an admin; each sign-up gets its own budget. */
export const signupCodes = pgTable("signup_codes", {
  id: id(),
  /** Uppercase, no dash. See src/lib/signup-code.ts. */
  code: text("code").notNull().unique(),
  /** Who it is for, seen by admins only. */
  label: text("label"),
  maxUses: integer("max_uses").notNull(),
  usedCount: integer("used_count").notNull().default(0),
  active: boolean("active").notNull().default(true),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/** How often something was tried lately, such as signing in. See src/lib/rate-limit.ts. */
export const rateLimits = pgTable("rate_limits", {
  /** sha256 of what is being limited, so emails and addresses are not stored. */
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  resetAt: timestamp("reset_at", { withTimezone: true }).notNull(),
});

// ── Money in ────────────────────────────────────────────────────────────────

/** A paycheck schedule, e.g. "Rob's paycheck, $2,400 every other Friday". */
export const incomeSources = pgTable("income_sources", {
  id: id(),
  householdId: householdId(),
  name: text("name").notNull(),
  amountCents: integer("amount_cents").notNull(),
  frequency: text("frequency", { enum: FREQUENCIES }).notNull(),
  /** A real payday on this schedule; later paydays are computed from it. */
  anchorDate: date("anchor_date", { mode: "string" }).notNull(),
  /** Semimonthly only: the second day of the month (31 means last day). */
  secondDay: integer("second_day"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

/** One concrete payday. Created from income sources, or added by hand (bonus). */
export const paydays = pgTable(
  "paydays",
  {
    id: id(),
    householdId: householdId(),
    incomeSourceId: uuid("income_source_id").references(() => incomeSources.id, {
      onDelete: "set null",
    }),
    name: text("name").notNull(),
    date: date("date", { mode: "string" }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    /** True once the user edits the amount, so schedule resyncs leave it alone. */
    amountOverridden: boolean("amount_overridden").notNull().default(false),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("paydays_source_date_idx").on(t.incomeSourceId, t.date),
    index("paydays_household_date_idx").on(t.householdId, t.date),
  ],
);

// ── Money out: bills and subscriptions ──────────────────────────────────────

export const accounts = pgTable("accounts", {
  id: id(),
  householdId: householdId(),
  name: text("name").notNull(),
  type: text("type", { enum: ACCOUNT_TYPES }).notNull().default("checking"),
  /** Money owed is negative. Only used until the account has a balance check. */
  startingBalanceCents: integer("starting_balance_cents").notNull().default(0),
  /** Debts only. Yearly rate in hundredths of a percent: 19.99% is 1999. */
  aprBps: integer("apr_bps"),
  /** Debts only. The regular monthly payment, used when no bill is linked to the debt. */
  monthlyPaymentCents: integer("monthly_payment_cents"),
  /** Debts only. What was first borrowed, as a positive number, to measure progress from. */
  originalDebtCents: integer("original_debt_cents"),
  /** Where transactions come from. "plaid" is reserved for the bank-sync provider. */
  provider: text("provider", { enum: ["manual", "plaid"] }).notNull().default("manual"),
  providerItemId: text("provider_item_id"),
  providerAccountId: text("provider_account_id"),
  mask: text("mask"),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
});

/**
 * A balance the user read off their bank or statement. Transactions up to and
 * including that date are already part of it, so later imports of older
 * transactions do not change the balance (see src/lib/balance.ts).
 */
export const balanceChecks = pgTable(
  "balance_checks",
  {
    id: id(),
    householdId: householdId(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    balanceCents: integer("balance_cents").notNull(),
    checkedAt: timestamp("checked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("balance_checks_account_date_idx").on(t.accountId, t.date)],
);

/** A spending or saving "job" for dollars: Groceries, Gas, Emergency fund. */
export const categories = pgTable("categories", {
  id: id(),
  householdId: householdId(),
  name: text("name").notNull(),
  groupName: text("group_name").notNull().default("Everyday"),
  /** An emoji. Null means one is picked from the name (src/lib/category-icon.ts). */
  icon: text("icon"),
  /** The usual amount to set aside each payday; used by "Use my usual amounts". */
  defaultPerPaydayCents: integer("default_per_payday_cents").notNull().default(0),
  sortOrder: integer("sort_order").notNull().default(0),
  archived: boolean("archived").notNull().default(false),
  createdAt: createdAt(),
});

/**
 * Something the household is saving for. What is saved so far comes from an
 * account's balance, from a category's available money, or is typed in.
 */
export const goals = pgTable(
  "goals",
  {
    id: id(),
    householdId: householdId(),
    name: text("name").notNull(),
    icon: text("icon"),
    targetCents: integer("target_cents").notNull(),
    targetDate: date("target_date", { mode: "string" }),
    /** At most one of accountId and categoryId is set. With neither, savedCents is used. */
    accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    savedCents: integer("saved_cents").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("goals_household_idx").on(t.householdId)],
);

/** A recurring bill or subscription. */
export const bills = pgTable("bills", {
  id: id(),
  householdId: householdId(),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["bill", "subscription"] }).notNull().default("bill"),
  amountCents: integer("amount_cents").notNull(),
  frequency: text("frequency", { enum: FREQUENCIES }).notNull().default("monthly"),
  /** First (or next) due date; later due dates are computed from it. */
  anchorDate: date("anchor_date", { mode: "string" }).notNull(),
  secondDay: integer("second_day"),
  endDate: date("end_date", { mode: "string" }),
  autopay: boolean("autopay").notNull().default(false),
  accountId: uuid("account_id").references(() => accounts.id, { onDelete: "set null" }),
  /** The debt this bill pays down, if any. Paying the bill lowers what is owed on it. */
  debtAccountId: uuid("debt_account_id").references(() => accounts.id, { onDelete: "set null" }),
  url: text("url"),
  notes: text("notes"),
  active: boolean("active").notNull().default(true),
  createdAt: createdAt(),
});

/** One concrete due date of a bill. */
export const billOccurrences = pgTable(
  "bill_occurrences",
  {
    id: id(),
    householdId: householdId(),
    billId: uuid("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    dueDate: date("due_date", { mode: "string" }).notNull(),
    amountCents: integer("amount_cents").notNull(),
    /** True once the user edits this occurrence's amount. */
    amountOverridden: boolean("amount_overridden").notNull().default(false),
    status: text("status", { enum: ["due", "paid", "skipped"] }).notNull().default("due"),
    paidOn: date("paid_on", { mode: "string" }),
    /**
     * Which payday pays for this. Null means "the last payday on or before the
     * due date" (see src/lib/assign.ts). Set when the user moves a bill.
     */
    paydayId: uuid("payday_id").references(() => paydays.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("bill_occurrences_bill_due_idx").on(t.billId, t.dueDate),
    index("bill_occurrences_household_due_idx").on(t.householdId, t.dueDate),
  ],
);

/** Dollars from one payday given a job other than a bill. */
export const allocations = pgTable(
  "allocations",
  {
    id: id(),
    householdId: householdId(),
    paydayId: uuid("payday_id")
      .notNull()
      .references(() => paydays.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    amountCents: integer("amount_cents").notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("allocations_payday_category_idx").on(t.paydayId, t.categoryId)],
);

// ── Transactions ────────────────────────────────────────────────────────────

export const importBatches = pgTable("import_batches", {
  id: id(),
  householdId: householdId(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "cascade" }),
  source: text("source").notNull().default("csv"),
  filename: text("filename"),
  importedCount: integer("imported_count").notNull().default(0),
  duplicateCount: integer("duplicate_count").notNull().default(0),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

export const transactions = pgTable(
  "transactions",
  {
    id: id(),
    householdId: householdId(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    date: date("date", { mode: "string" }).notNull(),
    /** Negative is money out, positive is money in. */
    amountCents: integer("amount_cents").notNull(),
    payee: text("payee").notNull(),
    memo: text("memo"),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    billOccurrenceId: uuid("bill_occurrence_id").references(() => billOccurrences.id, {
      onDelete: "set null",
    }),
    /**
     * Set on money moved between accounts and on debt payments. Both sides of
     * a transfer share the id. These are not spending that needs a category.
     */
    transferId: uuid("transfer_id"),
    source: text("source", { enum: ["manual", "csv", "plaid"] }).notNull().default("manual"),
    /** Provider's transaction id (Plaid transaction_id), when there is one. */
    externalId: text("external_id"),
    /** Stable fingerprint used to skip duplicates on re-import. */
    dedupeKey: text("dedupe_key").notNull(),
    importBatchId: uuid("import_batch_id").references(() => importBatches.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("transactions_account_dedupe_idx").on(t.accountId, t.dedupeKey),
    index("transactions_household_date_idx").on(t.householdId, t.date),
    index("transactions_transfer_idx").on(t.transferId),
  ],
);
