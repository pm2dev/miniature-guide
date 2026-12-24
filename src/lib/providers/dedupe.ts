import { createHash } from "node:crypto";
import type { NormalizedTransaction } from "./types";

/** "  STARBUCKS   #12 " → "starbucks #12". */
export function normalizePayee(payee: string): string {
  return payee.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * A fingerprint per row, in the same order as `rows`, used to skip duplicates.
 * Rows with a provider id use it. Otherwise the key is built from date, amount,
 * payee and the row's position among identical rows in this batch, so two real
 * purchases on one day both import but re-uploading the same file adds nothing.
 */
export function dedupeKeys(rows: NormalizedTransaction[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    if (row.externalId) return `ext:${row.externalId}`;
    const base = `${row.date}|${row.amountCents}|${normalizePayee(row.payee)}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return createHash("sha256").update(`${base}|${n}`).digest("hex");
  });
}
