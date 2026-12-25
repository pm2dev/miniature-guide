# Payday

A payday-based budgeting app. Each paycheck gets a plan: the bills due before the next payday, the other jobs you give your dollars, and what is left to assign.

## Features

- **Payday plans:** bills line up under the paycheck that pays them (the last payday on or before the due date). Move a bill to another payday, change one month's amount, mark bills paid, skip one.
- **Bills and subscriptions:** weekly through yearly schedules, autopay flag, monthly and yearly cost totals.
- **Spending money:** assign what is left to categories each payday and see what is still available in each.
- **Accounts and debt:** balances across checking, savings, cash, cards and loans, transfers between them, and a debt payoff plan (smallest balance or highest interest first) with progress by month.
- **Transactions:** manual entry and CSV upload with column matching and duplicate detection. Imports go through `src/lib/providers/ingest.ts`, the same path a bank-sync provider (Plaid stub in `src/lib/providers/plaid.ts`) will use.
- **Get started guide:** `/guide` ticks off setup steps from the household's own data (`src/lib/setup.ts`) and explains each screen (`src/app/(app)/guide/content.ts`).
- **Households:** invite a partner with a link; every record is scoped to a household.

## Run locally

```bash
cp .env.example .env        # point DATABASE_URL at a Postgres database
npm install
npm run db:migrate
npm run dev
```

## Deploy on Railway

One service built from this repo plus a Postgres database. Set `DATABASE_URL=${{Postgres.DATABASE_URL}}` on the service. `npm start` applies migrations, then serves. 

People need a code to sign up once `ADMIN_EMAILS` or `SIGNUP_CODE` is set:

- `ADMIN_EMAILS`: comma-separated emails of the people who get the Admin screen (`/admin`), where they create invite codes and choose how many people can use each one. Emails are not verified, so create the admin's account before adding its email here.
- `SIGNUP_CODE`: one shared code with no limit. Use it to create the first account, then remove it.

## Checks

`npm run typecheck`, `npm run lint`, `npm test`. Conventions are in `AGENTS.md`.
