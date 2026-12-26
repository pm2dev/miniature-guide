import { describe, expect, it } from "vitest";
import {
  breakDown,
  capSlices,
  classify,
  cumulativeSpending,
  flowTotals,
  foldSlices,
  periodEnd,
  periodLabel,
  periodStart,
  type FlowTransaction,
} from "./cash-flow";
import { iconFor, parseIcon } from "./category-icon";
import { moveWidget, readLayout, WIDGETS } from "./dashboard";
import { goalPercent, perPayday } from "./goal-math";
import { balanceSeries, rangeStart, sampleDates, sumSeries } from "./net-worth";
import { layoutSankey } from "./sankey";

const txn = (over: Partial<FlowTransaction>): FlowTransaction => ({
  date: "2026-12-05",
  amountCents: -1_000,
  payee: "Shop",
  accountType: "checking",
  isTransfer: false,
  billName: null,
  billDebtType: null,
  categoryId: null,
  categoryName: null,
  categoryIcon: null,
  groupName: null,
  ...over,
});
const food = { categoryId: "c1", categoryName: "Groceries", groupName: "Everyday" };

describe("cash flow", () => {
  it("leaves out transfers and card payments, so purchases count once", () => {
    expect(classify(txn({ isTransfer: true }))).toBeNull();
    expect(classify(txn({ billName: "Visa", billDebtType: "credit" }))).toBeNull();
    expect(classify(txn({ accountType: "credit", amountCents: 5_000 }))).toBeNull();
    expect(classify(txn({ accountType: "credit" }))).toBe("expense");
    expect(classify(txn({ billName: "Car", billDebtType: "loan" }))).toBe("expense");
  });
  it("treats categorised money in as a refund", () => {
    const totals = flowTotals([
      txn({ amountCents: 200_000, payee: "Work" }),
      txn({ ...food, amountCents: -60_000 }),
      txn({ ...food, amountCents: 10_000 }),
    ]);
    expect(totals).toEqual({ incomeCents: 200_000, expenseCents: 50_000, netCents: 150_000, savingsRate: 75 });
  });
  it("has no savings rate without income", () => {
    expect(flowTotals([txn({})]).savingsRate).toBeNull();
  });
  it("breaks spending down and folds the tail", () => {
    const list = [txn({ ...food, amountCents: -500 }), txn({ billName: "Rent", amountCents: -900 }), txn({ amountCents: -100 })];
    expect(breakDown(list, "expense", "category").map((s) => [s.name, s.cents])).toEqual([
      ["Bills", 900],
      ["Groceries", 500],
      ["Uncategorised", 100],
    ]);
    expect(foldSlices(breakDown(list, "expense", "category"), 2).map((s) => [s.name, s.cents])).toEqual([
      ["Bills", 900],
      ["Everything else", 600],
    ]);
  });
  it("shortens a long list without changing its total", () => {
    const slices = breakDown(
      ["A", "B", "C", "D"].map((payee, i) => txn({ payee, amountCents: -100 * (i + 1) })),
      "expense",
      "payee",
    );
    expect(capSlices(slices, 4)).toEqual(slices);
    expect(capSlices(slices, 2).map((s) => [s.name, s.cents])).toEqual([
      ["D", 400],
      ["C", 300],
      ["2 more", 300],
    ]);
  });
  it("adds spending up day by day, through today only", () => {
    const list = [txn({ date: "2026-12-01" }), txn({ date: "2026-12-03" }), txn({ date: "2026-12-09" })];
    expect(cumulativeSpending(list, "2026-12-15", "2026-12-04")).toEqual([1_000, 1_000, 2_000, 2_000]);
  });
  it("finds periods across year ends", () => {
    expect(periodStart("2026-02-14", "month", -2)).toBe("2025-12-01");
    expect(periodStart("2026-02-14", "quarter", -1)).toBe("2025-10-01");
    expect(periodEnd("2025-10-01", "quarter")).toBe("2025-12-31");
    expect(periodEnd("2026-01-01", "year")).toBe("2026-12-31");
    expect(periodLabel("2025-10-01", "quarter")).toBe("Q4 2025");
    expect(periodLabel("2025-10-01", "month")).toBe("October 2025");
  });
});

describe("net worth", () => {
  it("samples dates evenly and always includes both ends", () => {
    expect(sampleDates("2026-01-01", "2026-01-04")).toEqual(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"]);
    const year = sampleDates("2025-12-25", "2026-12-25");
    expect(year.length).toBeLessThanOrEqual(91);
    expect(year[0]).toBe("2025-12-25");
    expect(year.at(-1)).toBe("2026-12-25");
    expect(new Set(year).size).toBe(year.length);
    expect(sampleDates("2026-01-01", "2026-01-01")).toEqual(["2026-01-01"]);
  });
  it("does not start before the first record", () => {
    expect(rangeStart("1Y", "2026-12-25", "2026-11-01")).toBe("2026-11-01");
    expect(rangeStart("1M", "2026-03-31", "2020-01-01")).toBe("2026-02-28");
  });
  it("adds accounts and debts together", () => {
    const check = (balanceCents: number) => [{ date: "2026-01-03", balanceCents, checkedAt: new Date(0) }];
    const spent = { date: "2026-01-02", amountCents: -500, source: "csv" as const, createdAt: new Date(0) };
    const series = balanceSeries(
      [
        { id: "a", startingBalanceCents: 0, checks: check(10_000), transactions: [spent] },
        { id: "b", startingBalanceCents: 0, checks: check(-4_000), transactions: [] },
      ],
      ["2026-01-01", "2026-01-02", "2026-01-03"],
    );
    expect(sumSeries(series.values(), 3)).toEqual([6_500, 6_000, 6_000]);
  });
});

describe("goals", () => {
  const pay = { frequency: "biweekly" as const, anchorDate: "2026-01-02" };
  it("splits what is left over the paydays before the date", () => {
    const goal = { targetCents: 100_000, savedCents: 40_000, targetDate: "2026-02-14" };
    expect(perPayday(goal, [pay], "2026-01-01")).toEqual({ cents: 15_000, paydays: 4 });
    expect(perPayday({ ...goal, savedCents: 100_000 }, [pay], "2026-01-01")).toBeNull();
    expect(perPayday({ ...goal, targetDate: null }, [pay], "2026-01-01")).toBeNull();
    expect(perPayday(goal, [pay], "2026-03-01")).toBeNull();
  });
  it("says 100 only when the goal is met", () => {
    expect(goalPercent(99_999, 100_000)).toBe(99);
    expect(goalPercent(100_000, 100_000)).toBe(100);
    expect(goalPercent(-500, 100_000)).toBe(0);
  });
});

describe("dashboard layout", () => {
  it("keeps the saved order, drops unknown widgets and adds new ones", () => {
    const layout = readLayout([{ id: "goals", hidden: true }, { id: "gone", hidden: false }, { id: "goals", hidden: false }]);
    expect(layout[0]).toEqual({ id: "goals", hidden: true });
    expect(layout).toHaveLength(WIDGETS.length);
  });
  it("moves within the list only", () => {
    const layout = readLayout(null);
    expect(moveWidget(layout, layout[0].id, 1)[1]).toBe(layout[0]);
    expect(moveWidget(layout, layout[0].id, -1)).toBe(layout);
    expect(moveWidget(layout, "nope", 1)).toBe(layout);
  });
});

describe("icons", () => {
  it("prefers the chosen icon", () => {
    expect(iconFor("Groceries")).toBe("🛒");
    expect(iconFor("Groceries", "🥦")).toBe("🥦");
    expect(iconFor("Zzz")).toBe("🏷️");
  });
  it("accepts one emoji and nothing else", () => {
    expect(parseIcon("")).toBeNull();
    expect(parseIcon("👨‍👩‍👧")).toBe("👨‍👩‍👧");
    expect(parseIcon("🇨🇦")).toBe("🇨🇦");
    expect(parseIcon("ab")).toBeUndefined();
    expect(parseIcon("7")).toBeUndefined();
    expect(parseIcon("🛒🛒")).toBeUndefined();
  });
});

describe("sankey", () => {
  it("stays inside the box and lines both sides up with the middle", () => {
    const item = (key: string, cents: number) => ({ key, name: key, cents });
    const s = layoutSankey([item("pay", 1_000)], [item("a", 600), item("b", 300), item("c", 100)], { width: 800, height: 300 });
    const heights = (nodes: { height: number }[]) => nodes.reduce((n, x) => n + x.height, 0);
    expect(heights(s.right)).toBeCloseTo(s.middle.height);
    expect(heights(s.left)).toBeCloseTo(s.middle.height);
    expect(s.right[0].y).toBeCloseTo(0);
    expect(s.right[2].y + s.right[2].height).toBeCloseTo(300);
    expect(s.rightPaths).toHaveLength(3);
  });
});
