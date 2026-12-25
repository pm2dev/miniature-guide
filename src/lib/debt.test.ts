import { describe, expect, it } from "vitest";
import { balanceAt, type BalanceTransaction } from "./balance";
import { monthLabel, monthsText, payoffOrder, percentPaid, planPayoff } from "./debt";

const card = { id: "card", owedCents: 500_000, aprBps: 2400, monthlyPaymentCents: 15_000 };
const loan = { id: "loan", owedCents: 200_000, aprBps: 600, monthlyPaymentCents: 10_000 };

describe("planPayoff", () => {
  it("counts months with no interest", () => {
    const plan = planPayoff([{ ...loan, aprBps: null }], { strategy: "snowball", extraCents: 0 });
    expect(plan.months).toBe(20);
    expect(plan.interestCents).toBe(0);
  });
  it("adds a month's interest before the payment", () => {
    const plan = planPayoff([{ id: "a", owedCents: 100_000, aprBps: 1200, monthlyPaymentCents: 101_000 }], {
      strategy: "avalanche",
      extraCents: 0,
    });
    expect(plan.months).toBe(1);
    expect(plan.interestCents).toBe(1_000);
  });
  it("orders by balance or by rate", () => {
    expect(payoffOrder([card, loan], "snowball").map((d) => d.id)).toEqual(["loan", "card"]);
    expect(payoffOrder([loan, card], "avalanche").map((d) => d.id)).toEqual(["card", "loan"]);
  });
  it("costs less interest by rate, and clears the small debt sooner by balance", () => {
    const snow = planPayoff([card, loan], { strategy: "snowball", extraCents: 20_000 });
    const aval = planPayoff([card, loan], { strategy: "avalanche", extraCents: 20_000 });
    expect(aval.interestCents).toBeLessThan(snow.interestCents);
    expect(snow.paidOffIn.get("loan")!).toBeLessThan(aval.paidOffIn.get("loan")!);
  });
  it("rolls a cleared debt's payment into the next one", () => {
    const debts = [
      { id: "a", owedCents: 10_000, aprBps: null, monthlyPaymentCents: 10_000 },
      { id: "b", owedCents: 30_000, aprBps: null, monthlyPaymentCents: 5_000 },
    ];
    expect(planPayoff(debts, { strategy: "snowball", extraCents: 0 }).months).toBe(3);
    expect(planPayoff(debts, { strategy: "snowball", extraCents: 0, rollOver: false }).months).toBe(6);
  });
  it("says never when payments do not cover the interest", () => {
    const plan = planPayoff([{ ...card, monthlyPaymentCents: 5_000 }], { strategy: "snowball", extraCents: 0 });
    expect(plan.months).toBeNull();
    expect(plan.paidOffIn.size).toBe(0);
  });
  it("ignores debts that are paid off or overpaid", () => {
    expect(planPayoff([{ ...card, owedCents: -500 }], { strategy: "snowball", extraCents: 0 }).months).toBe(0);
  });
});

describe("labels", () => {
  it("formats months", () => {
    expect(monthLabel("2026-12-24", 1)).toBe("Jan 2027");
    expect(monthLabel("2026-12-24", 15)).toBe("Mar 2028");
    expect(monthsText(14)).toBe("1 year 2 months");
    expect(monthsText(24)).toBe("2 years");
  });
  it("measures progress", () => {
    expect(percentPaid(75, 100)).toBe(25);
    expect(percentPaid(120, 100)).toBe(0);
    expect(percentPaid(0, 0)).toBe(100);
  });
});

describe("balanceAt", () => {
  const noon = new Date("2026-12-10T12:00:00Z");
  const txn = (date: string, amountCents: number, more: Partial<BalanceTransaction> = {}): BalanceTransaction => ({
    date,
    amountCents,
    source: "csv",
    createdAt: new Date("2026-12-20T00:00:00Z"),
    ...more,
  });
  const check = { date: "2026-12-10", balanceCents: 50_000, checkedAt: noon };

  it("adds everything to the starting balance when nothing was checked", () => {
    expect(balanceAt(1_000, [], [txn("2026-12-01", 200), txn("2026-12-30", 999)], "2026-12-15")).toBe(1_200);
  });
  it("is not changed by importing transactions from before the check", () => {
    expect(balanceAt(0, [check], [txn("2026-12-01", -700), txn("2026-12-10", -300), txn("2026-12-11", -100)], "2026-12-31")).toBe(
      49_900,
    );
  });
  it("counts same-day entries typed in after the check only", () => {
    const later = txn("2026-12-10", 400, { source: "manual", createdAt: new Date("2026-12-10T13:00:00Z") });
    const earlier = txn("2026-12-10", 900, { source: "manual", createdAt: new Date("2026-12-10T11:00:00Z") });
    expect(balanceAt(0, [check], [later, earlier], "2026-12-10")).toBe(50_400);
  });
  it("works backward from the first check", () => {
    expect(balanceAt(0, [check], [txn("2026-12-05", -700)], "2026-12-04")).toBe(50_700);
    expect(balanceAt(0, [check], [txn("2026-12-05", -700)], "2026-12-05")).toBe(50_000);
  });
  it("starts again from a newer check", () => {
    const newer = { ...check, date: "2026-12-20", balanceCents: 10 };
    expect(balanceAt(0, [newer, check], [txn("2026-12-12", 5)], "2026-12-15")).toBe(50_005);
    expect(balanceAt(0, [newer, check], [txn("2026-12-12", 5)], "2026-12-21")).toBe(10);
  });
});
