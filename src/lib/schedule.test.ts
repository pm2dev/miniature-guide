import { describe, expect, it } from "vitest";
import { monthlyEquivalentCents, nextOccurrence, occurrencesBetween } from "./schedule";
import { assignOccurrences } from "./assign";
import { parseCents, formatCents } from "./money";
import { ymd, addDays, diffDays } from "./dates";

describe("dates", () => {
  it("clamps and rolls months", () => {
    expect(ymd(2027, 2, 31)).toBe("2027-02-28");
    expect(ymd(2028, 2, 31)).toBe("2028-02-29");
    expect(ymd(2026, 14, 5)).toBe("2027-02-05");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(diffDays("2027-01-01", "2026-12-25")).toBe(7);
  });
});

describe("occurrencesBetween", () => {
  it("biweekly from an anchor", () => {
    expect(
      occurrencesBetween({ frequency: "biweekly", anchorDate: "2027-01-01" }, "2027-01-01", "2027-02-15"),
    ).toEqual(["2027-01-01", "2027-01-15", "2027-01-29", "2027-02-12"]);
  });
  it("biweekly starting mid-window stays on the anchor's cadence", () => {
    expect(
      occurrencesBetween({ frequency: "biweekly", anchorDate: "2027-01-01" }, "2027-03-01", "2027-03-31"),
    ).toEqual(["2027-03-12", "2027-03-26"]);
  });
  it("never yields dates before the anchor", () => {
    expect(
      occurrencesBetween({ frequency: "weekly", anchorDate: "2027-01-08" }, "2026-12-01", "2027-01-16"),
    ).toEqual(["2027-01-08", "2027-01-15"]);
  });
  it("monthly on the 31st clamps to month end", () => {
    expect(
      occurrencesBetween({ frequency: "monthly", anchorDate: "2027-01-31" }, "2027-01-01", "2027-04-30"),
    ).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });
  it("quarterly and yearly", () => {
    expect(
      occurrencesBetween({ frequency: "quarterly", anchorDate: "2027-01-15" }, "2027-02-01", "2027-12-31"),
    ).toEqual(["2027-04-15", "2027-07-15", "2027-10-15"]);
    expect(
      occurrencesBetween({ frequency: "yearly", anchorDate: "2026-03-10" }, "2027-01-01", "2028-12-31"),
    ).toEqual(["2027-03-10", "2028-03-10"]);
  });
  it("semimonthly 15th and last day", () => {
    expect(
      occurrencesBetween(
        { frequency: "semimonthly", anchorDate: "2027-01-15", secondDay: 31 },
        "2027-01-01",
        "2027-03-01",
      ),
    ).toEqual(["2027-01-15", "2027-01-31", "2027-02-15", "2027-02-28"]);
  });
  it("semimonthly defaults the second day 15 days apart", () => {
    expect(
      occurrencesBetween({ frequency: "semimonthly", anchorDate: "2027-01-01" }, "2027-01-01", "2027-01-31"),
    ).toEqual(["2027-01-01", "2027-01-16"]);
  });
  it("once and endDate", () => {
    expect(occurrencesBetween({ frequency: "once", anchorDate: "2027-01-10" }, "2027-01-01", "2027-12-31")).toEqual([
      "2027-01-10",
    ]);
    expect(
      occurrencesBetween(
        { frequency: "monthly", anchorDate: "2027-01-10", endDate: "2027-02-20" },
        "2027-01-01",
        "2027-12-31",
      ),
    ).toEqual(["2027-01-10", "2027-02-10"]);
  });
  it("nextOccurrence", () => {
    expect(nextOccurrence({ frequency: "monthly", anchorDate: "2026-01-05" }, "2026-12-24")).toBe("2027-01-05");
  });
});

describe("monthlyEquivalentCents", () => {
  it("normalises to a month", () => {
    expect(monthlyEquivalentCents(12000, "yearly")).toBe(1000);
    expect(monthlyEquivalentCents(1000, "biweekly")).toBe(2167);
    expect(monthlyEquivalentCents(1000, "once")).toBe(0);
  });
});

describe("assignOccurrences", () => {
  const paydays = [
    { id: "p1", date: "2027-01-01" },
    { id: "p2", date: "2027-01-15" },
    { id: "p3", date: "2027-01-29" },
  ];
  it("uses the last payday on or before the due date", () => {
    const { byPayday, unassigned } = assignOccurrences(paydays, [
      { id: "a", dueDate: "2026-12-28", paydayId: null },
      { id: "b", dueDate: "2027-01-01", paydayId: null },
      { id: "c", dueDate: "2027-01-14", paydayId: null },
      { id: "d", dueDate: "2027-01-15", paydayId: null },
      { id: "e", dueDate: "2027-03-01", paydayId: null },
    ]);
    expect(unassigned.map((o) => o.id)).toEqual(["a"]);
    expect(byPayday.get("p1")!.map((o) => o.id)).toEqual(["b", "c"]);
    expect(byPayday.get("p2")!.map((o) => o.id)).toEqual(["d"]);
    expect(byPayday.get("p3")!.map((o) => o.id)).toEqual(["e"]);
  });
  it("honours a manual move, and ignores a move to an unknown payday", () => {
    const { byPayday } = assignOccurrences(paydays, [
      { id: "a", dueDate: "2027-01-20", paydayId: "p1" },
      { id: "b", dueDate: "2027-01-20", paydayId: "gone" },
    ]);
    expect(byPayday.get("p1")!.map((o) => o.id)).toEqual(["a"]);
    expect(byPayday.get("p2")!.map((o) => o.id)).toEqual(["b"]);
  });
});

describe("money", () => {
  it("parses typed amounts", () => {
    expect(parseCents("1,234.56")).toBe(123456);
    expect(parseCents("$12")).toBe(1200);
    expect(parseCents("(45.10)")).toBe(-4510);
    expect(parseCents("-3.5")).toBe(-350);
    expect(parseCents(".99")).toBe(99);
    expect(parseCents("19.99")).toBe(1999);
    expect(parseCents("abc")).toBeNull();
    expect(parseCents("")).toBeNull();
  });
  it("formats", () => {
    expect(formatCents(123456)).toBe("$1,234.56");
    expect(formatCents(-500)).toBe("-$5.00");
  });
});
