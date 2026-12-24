import type { ISODate } from "@/lib/dates";

/**
 * One transaction in the app's own shape. CSV upload and any bank-sync service
 * both produce these and hand them to ingestTransactions (./ingest.ts).
 */
export interface NormalizedTransaction {
  date: ISODate;
  /** Integer cents. Negative is money out, positive is money in. */
  amountCents: number;
  payee: string;
  memo?: string | null;
  /** The provider's own stable transaction id, when it has one. */
  externalId?: string | null;
}

/** The parts of an `accounts` row a sync provider needs. */
export interface ProviderAccount {
  id: string;
  householdId: string;
  /** The provider's id for the login/institution link (Plaid item_id). */
  providerItemId: string | null;
  /** The provider's id for this particular account (Plaid account_id). */
  providerAccountId: string | null;
}

/** What a bank-sync service must implement. */
export interface TransactionProvider {
  /** Also used as the `source` of the transactions it brings in. */
  id: "plaid";
  /**
   * Returns the transactions added since `cursor` (null on the first sync),
   * already mapped to our shape and sign convention, plus the cursor to save
   * and pass in next time. Set `externalId` on every row so repeat syncs do
   * not create duplicates.
   */
  fetchTransactions(
    account: ProviderAccount,
    cursor: string | null,
  ): Promise<{ transactions: NormalizedTransaction[]; nextCursor: string | null }>;
}
