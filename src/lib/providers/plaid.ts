import type { TransactionProvider } from "./types";

/**
 * Stub for Plaid bank sync. To finish it:
 *
 * 1. Add PLAID_CLIENT_ID, PLAID_SECRET and PLAID_ENV, and either the `plaid`
 *    package or plain fetch calls.
 * 2. On the server, create a link token (/link/token/create) and open Plaid
 *    Link in the browser with it.
 * 3. Send the public token Link returns back to the server and exchange it
 *    (/item/public_token/exchange) for an access token. The access token is a
 *    secret: store it encrypted, never send it to the browser.
 * 4. On the matching `accounts` row set provider = "plaid", providerItemId (the
 *    item_id) and providerAccountId (the Plaid account_id).
 * 5. In fetchTransactions, call /transactions/sync with the saved cursor until
 *    has_more is false, keeping only rows for providerAccountId. The schema has
 *    no place for the access token or cursor yet, so that needs a migration.
 * 6. Map each row to NormalizedTransaction: externalId = transaction_id,
 *    date = date, payee = merchant_name ?? name, and
 *    amountCents = -Math.round(amount * 100), because Plaid reports money out
 *    as a positive number.
 * 7. Pass the rows to ingestTransactions with source "plaid", then save
 *    nextCursor. Sync also reports `modified` and `removed` rows (a pending
 *    charge is removed and re-added when it posts); handle those too.
 *
 * Plaid rows do not de-duplicate against earlier CSV uploads, so when linking
 * an account, ignore synced rows dated before the last CSV transaction.
 */
export const plaidProvider: TransactionProvider = {
  id: "plaid",
  async fetchTransactions() {
    throw new Error("Plaid is not configured");
  },
};
