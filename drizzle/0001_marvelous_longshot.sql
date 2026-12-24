CREATE TABLE "balance_checks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"household_id" uuid NOT NULL,
	"account_id" uuid NOT NULL,
	"date" date NOT NULL,
	"balance_cents" integer NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "apr_bps" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "monthly_payment_cents" integer;--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "original_debt_cents" integer;--> statement-breakpoint
ALTER TABLE "bills" ADD COLUMN "debt_account_id" uuid;--> statement-breakpoint
ALTER TABLE "households" ADD COLUMN "debt_strategy" text DEFAULT 'snowball' NOT NULL;--> statement-breakpoint
ALTER TABLE "households" ADD COLUMN "debt_extra_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "transfer_id" uuid;--> statement-breakpoint
ALTER TABLE "balance_checks" ADD CONSTRAINT "balance_checks_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "balance_checks" ADD CONSTRAINT "balance_checks_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "balance_checks_account_date_idx" ON "balance_checks" USING btree ("account_id","date");--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_debt_account_id_accounts_id_fk" FOREIGN KEY ("debt_account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transactions_transfer_idx" ON "transactions" USING btree ("transfer_id");