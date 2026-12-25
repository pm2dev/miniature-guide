/**
 * Pure helpers for reading bank CSV exports. Runs in the browser and on the
 * server, so no Node or database imports here.
 */
import { fromUTC, toUTC, type ISODate } from "./dates";
import { parseCents } from "./money";
import type { NormalizedTransaction } from "./providers/types";

export const MAX_IMPORT_ROWS = 5000;
export const MAX_PAYEE_LENGTH = 200;
export const MAX_MEMO_LENGTH = 500;
/** Largest amount the integer column holds, about $21 million. */
export const MAX_CENTS = 2_147_483_647;

/** Which CSV column feeds each field. Use either `amount` or `debit`/`credit`. */
export interface ColumnMapping {
  date: string | null;
  payee: string | null;
  amount: string | null;
  debit: string | null;
  credit: string | null;
  memo: string | null;
}

/** A "YYYY-MM-DD" that names a day that exists, between 1900 and 2100. */
export function isRealDate(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  if (text < "1900-01-01" || text > "2100-12-31") return false;
  const d = toUTC(text);
  return !Number.isNaN(d.getTime()) && fromUTC(d) === text;
}

export function detectColumns(headers: string[]): ColumnMapping {
  const cols = headers
    .filter((h) => h.trim() !== "")
    .map((raw) => ({ raw, name: raw.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() }));
  const used = new Set<string>();

  /** First unused header matching a name exactly (in priority order), else the loose test. */
  const pick = (exact: string[], loose?: (name: string) => boolean): string | null => {
    const free = cols.filter((c) => !used.has(c.raw));
    const found =
      exact.map((e) => free.find((c) => c.name === e)).find(Boolean) ??
      (loose ? free.find((c) => loose(c.name)) : undefined);
    if (!found) return null;
    used.add(found.raw);
    return found.raw;
  };
  const isLabel = (n: string) => /\b(type|indicator|date|balance|card|number)\b/.test(n);

  const date = pick(
    ["transaction date", "trans date", "date", "posting date", "posted date", "post date"],
    (n) => n.includes("date"),
  );
  const debit = pick(
    ["debit", "withdrawal", "withdrawals", "debit amount", "withdrawal amount", "amount debit"],
    (n) => /\b(debit|withdrawals?)\b/.test(n) && !/\b(credit|deposits?)\b/.test(n) && !isLabel(n),
  );
  const credit = pick(
    ["credit", "deposit", "deposits", "credit amount", "deposit amount", "amount credit"],
    (n) => /\b(credit|deposits?)\b/.test(n) && !/\b(debit|withdrawals?)\b/.test(n) && !isLabel(n),
  );
  const amount = pick(["amount", "transaction amount"], (n) => n.includes("amount") && !isLabel(n));
  let payee = pick(
    ["payee", "merchant", "merchant name", "description", "name", "transaction description", "original description"],
    (n) => /\b(description|payee|merchant)\b/.test(n),
  );
  let memo = pick(["memo", "notes", "note", "extended details"], (n) => n.includes("memo"));
  if (!payee && memo) [payee, memo] = [memo, null];

  // A single signed amount column wins over a debit/credit pair.
  return amount
    ? { date, payee, amount, debit: null, credit: null, memo }
    : { date, payee, amount: null, debit, credit, memo };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function buildDate(year: number, month: number, day: number): ISODate | null {
  const text = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return isRealDate(text) ? text : null;
}

/** Reads the date formats banks export. Ambiguous numbers are month first (US). */
export function parseBankDate(text: string): ISODate | null {
  const s = text.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return buildDate(+m[1], +m[2], +m[3]);

  m = /^(\d{1,2})([/-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(s);
  if (m) {
    const y = +m[4];
    return buildDate(m[4].length === 4 ? y : y < 70 ? 2000 + y : 1900 + y, +m[1], +m[3]);
  }

  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  m = /^(\d{1,2})[- ]([A-Za-z]{3,9})[- ](\d{4})$/.exec(s);
  if (m) return buildDate(+m[3], month(m[2]), +m[1]);
  m = /^([A-Za-z]{3,9})\.? (\d{1,2}), ?(\d{4})$/.exec(s);
  if (m) return buildDate(+m[3], month(m[1]), +m[2]);
  return null;
}

/**
 * Turns parsed CSV rows into transactions. `flipSign` applies to a single
 * amount column only (card exports where purchases are positive); debit and
 * credit columns already say which way the money went.
 */
export function mapRows(
  rows: Record<string, unknown>[],
  mapping: ColumnMapping,
  { flipSign = false }: { flipSign?: boolean } = {},
): { transactions: NormalizedTransaction[]; skipped: { line: number; reason: string }[] } {
  const transactions: NormalizedTransaction[] = [];
  const skipped: { line: number; reason: string }[] = [];

  rows.forEach((row, i) => {
    const line = i + 2; // line 1 is the header
    const cell = (col: string | null) => (col ? String(row[col] ?? "").trim() : "");
    const skip = (reason: string) => void skipped.push({ line, reason });

    const date = parseBankDate(cell(mapping.date));
    if (!date) return skip("The date could not be read.");

    let memo = cell(mapping.memo);
    let payee = cell(mapping.payee);
    if (!payee) [payee, memo] = [memo, ""];
    if (!payee) return skip("The description is empty.");

    let cents: number;
    if (mapping.amount) {
      const value = parseCents(cell(mapping.amount));
      if (value === null) return skip("The amount could not be read.");
      cents = flipSign ? -value : value;
    } else {
      const debitText = cell(mapping.debit);
      const creditText = cell(mapping.credit);
      const debit = debitText ? parseCents(debitText) : 0;
      const credit = creditText ? parseCents(creditText) : 0;
      if (debit === null || credit === null || (!debitText && !creditText)) {
        return skip("The amount could not be read.");
      }
      cents = Math.abs(credit) - Math.abs(debit);
    }
    if (cents === 0) return skip("The amount is zero.");
    if (Math.abs(cents) > MAX_CENTS) return skip("The amount is too large.");

    transactions.push({
      date,
      amountCents: cents,
      payee: payee.slice(0, MAX_PAYEE_LENGTH),
      memo: memo ? memo.slice(0, MAX_MEMO_LENGTH) : null,
    });
  });

  return { transactions, skipped };
}
