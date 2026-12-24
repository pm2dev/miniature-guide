import { describe, expect, it } from "vitest";
import { detectColumns, mapRows, parseBankDate, type ColumnMapping } from "./csv";
import { dedupeKeys } from "./providers/dedupe";

const mapping: ColumnMapping = {
  date: "Date",
  payee: "Description",
  amount: "Amount",
  debit: null,
  credit: null,
  memo: null,
};

describe("detectColumns", () => {
  it("finds a single amount column", () => {
    expect(detectColumns(["Posting Date", "Description", "Amount", "Type", "Balance", "Memo"])).toEqual({
      date: "Posting Date",
      payee: "Description",
      amount: "Amount",
      debit: null,
      credit: null,
      memo: "Memo",
    });
  });

  it("finds debit and credit columns and prefers the transaction date", () => {
    expect(detectColumns(["Posted Date", "Transaction Date", "Payee", "Debit", "Credit"])).toMatchObject({
      date: "Transaction Date",
      payee: "Payee",
      amount: null,
      debit: "Debit",
      credit: "Credit",
    });
  });

  it("handles withdrawal and deposit headers", () => {
    expect(detectColumns(["Date", "Name", "Withdrawal", "Deposit"])).toMatchObject({
      payee: "Name",
      debit: "Withdrawal",
      credit: "Deposit",
    });
  });
});

describe("parseBankDate", () => {
  it.each([
    ["2026-03-05", "2026-03-05"],
    ["3/5/2026", "2026-03-05"],
    ["03/05/26", "2026-03-05"],
    ["3-5-2026", "2026-03-05"],
    ["05-Mar-2026", "2026-03-05"],
    ["Mar 5, 2026", "2026-03-05"],
  ])("reads %s", (input, expected) => {
    expect(parseBankDate(input)).toBe(expected);
  });

  it.each(["", "soon", "13/01/2026", "2/30/2026", "2026-02-29"])("rejects %j", (input) => {
    expect(parseBankDate(input)).toBeNull();
  });
});

describe("mapRows", () => {
  it("reads a single amount column", () => {
    const { transactions, skipped } = mapRows(
      [
        { Date: "1/2/2026", Description: "Grocer", Amount: "-$1,045.10" },
        { Date: "1/3/2026", Description: "Payroll", Amount: "2400.00" },
      ],
      mapping,
    );
    expect(skipped).toEqual([]);
    expect(transactions.map((t) => t.amountCents)).toEqual([-104510, 240000]);
  });

  it("treats debit as money out and credit as money in", () => {
    const { transactions } = mapRows(
      [
        { Date: "1/2/2026", Description: "Rent", Debit: "900.00", Credit: "" },
        { Date: "1/2/2026", Description: "Fee", Debit: "-3.00", Credit: "" },
        { Date: "1/3/2026", Description: "Refund", Debit: "", Credit: "12.50" },
      ],
      { ...mapping, amount: null, debit: "Debit", credit: "Credit" },
    );
    expect(transactions.map((t) => t.amountCents)).toEqual([-90000, -300, 1250]);
  });

  it("flips the sign for card exports", () => {
    const { transactions } = mapRows([{ Date: "1/2/2026", Description: "Cafe", Amount: "4.50" }], mapping, {
      flipSign: true,
    });
    expect(transactions[0].amountCents).toBe(-450);
  });

  it("skips bad rows and says why", () => {
    const { transactions, skipped } = mapRows(
      [
        { Date: "nope", Description: "A", Amount: "1" },
        { Date: "1/2/2026", Description: "", Amount: "1" },
        { Date: "1/2/2026", Description: "B", Amount: "abc" },
        { Date: "1/2/2026", Description: "C", Amount: "1" },
      ],
      mapping,
    );
    expect(transactions).toHaveLength(1);
    expect(skipped.map((s) => s.line)).toEqual([2, 3, 4]);
  });
});

describe("dedupeKeys", () => {
  const row = { date: "2026-01-02", amountCents: -450, payee: "Cafe" };

  it("keeps identical rows in one batch apart, and is stable across uploads", () => {
    const first = dedupeKeys([row, row]);
    expect(first[0]).not.toBe(first[1]);
    const overlap = dedupeKeys([{ ...row, payee: "  CAFE " }, { ...row, date: "2026-01-03" }, row]);
    expect(overlap[0]).toBe(first[0]);
    expect(overlap[2]).toBe(first[1]);
    expect(first).not.toContain(overlap[1]);
  });

  it("uses the provider id when there is one", () => {
    expect(dedupeKeys([{ ...row, externalId: "abc" }])).toEqual(["ext:abc"]);
  });
});
