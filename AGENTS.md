<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Payday project conventions

Payday is a payday-based budgeting app: each paycheck gets a plan showing the bills it pays and what is left to assign.

- **Stack:** Next.js App Router (server components and server actions, no API layer), Drizzle ORM on Postgres, Tailwind v4. `cacheComponents` is off; every page renders per request.
- **Tenancy:** every page and server action starts with `const ctx = await requireContext()` (`src/lib/auth.ts`). Every query and mutation filters by `ctx.householdId`, including when looking up a row by id. Never trust an id from the client without that filter.
- **Admins** run the app, listed in `ADMIN_EMAILS`. Everything under `/admin` starts with `requireAdmin()` instead. An admin still sees only their own household's money.
- **Money** is integer cents. Parse typed input with `parseCents`, display with `formatCents` or `<Money>` (`src/lib/money.ts`). No floats.
- **Dates** are `"YYYY-MM-DD"` strings. Use `src/lib/dates.ts`; "today" is `ctx.today` (household timezone). Never `new Date(str)` for a calendar date.
- **Schedules:** `occurrencesBetween` in `src/lib/schedule.ts` expands a bill or paycheck schedule. Concrete rows (`paydays`, `bill_occurrences`) are materialised by `syncSchedule` in `src/lib/plan.ts`. After editing a bill call `resyncBill`; after editing an income source call `resyncIncomeSource`.
- **Which payday pays a bill:** the last payday on or before the due date, unless the user moved it (`src/lib/assign.ts`).
- **Balances:** always from `getAccounts` in `src/lib/accounts.ts`: the latest `balance_checks` row plus transactions after it. Money owed is negative; debts (`credit`, `loan`) show it as a positive "you owe".
- **Transfers and debt payments** are transactions with a `transferId`; both sides share it and are deleted together. After changing a due date's status, paid date or amount, call `syncDebtPayment` in the same database transaction, so a bill linked to a debt keeps it in step.
- **UI:** use the primitives in `src/components/ui.tsx` (server-safe) and `src/components/client.tsx` (`ActionForm`, `SubmitButton`, `ConfirmSubmit`). Phone first: single column, 44px touch targets, 16px inputs. Forms live on their own pages (`/bills/new`, `/bills/[id]`), not in modals. No `window.confirm`.
- **Overview pages** pass `wide` to `PageHeader` to use the full width on computers; forms stay narrow. On phones, pages without a tab are listed under `/more` (`src/components/nav.tsx`).
- **Color:** `brand` is for actions and links, `good` for paid, on track and money in, red for overdue and overspent. Charts use `chart-1` to `chart-3`, `income` and `expense` from `globals.css`, drawn with `src/components/charts.tsx`.
- **Cash flow** rules (what counts as income or spending) live in `classify` in `src/lib/cash-flow.ts`. Use it for any new spending total.
- **Form actions** have the signature `(prev: ActionResult, formData: FormData) => Promise<ActionResult>`, return `{ error }` with a plain-language message, and call `revalidatePath("/", "layout")` after writes.
- **Security:** anything that checks a password or a code calls `allowTry` first (`src/lib/rate-limit.ts`). Check every action argument at run time, bound ones included, because the browser can send any value. Scripts need the nonce from `src/proxy.ts`, so an inline or third-party script does not run without it.
- **Schema changes:** edit `src/db/schema.ts`, then `npm run db:generate`. Migrations run on start (`scripts/migrate.mjs`).
- **Guide:** `/guide` tells people how to use the app, naming buttons and screens by their exact labels. When you change or add a screen, update `src/app/(app)/guide/content.ts`.
- **Checks:** `npm run typecheck`, `npm run lint`, `npm test`.
