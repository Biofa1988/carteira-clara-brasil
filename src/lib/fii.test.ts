import { describe, expect, it } from "vitest";
import {
  capitalNeededForGoal,
  computePositions,
  goalProgress,
  isAlertTriggered,
  projectedMonthlyIncome,
} from "./fii";

describe("computePositions", () => {
  it("uses weighted average price including fees", () => {
    const p = computePositions([
      { ticker: "mxrf11", kind: "buy", quantity: 100, price: 10, fees: 0, trade_date: "2026-01-02" },
      { ticker: "MXRF11", kind: "buy", quantity: 100, price: 12, fees: 10, trade_date: "2026-02-02" },
    ])[0]!;
    expect(p.ticker).toBe("MXRF11");
    expect(p.quantity).toBe(200);
    expect(p.avgPrice).toBeCloseTo(11.05, 5);
  });

  it("sells keep the average price and book realized gain", () => {
    const p = computePositions([
      { ticker: "HGLG11", kind: "buy", quantity: 10, price: 150, fees: 0, trade_date: "2026-01-02" },
      { ticker: "HGLG11", kind: "sell", quantity: 4, price: 160, fees: 0, trade_date: "2026-03-02" },
    ])[0]!;
    expect(p.quantity).toBe(6);
    expect(p.avgPrice).toBe(150);
    expect(p.realized).toBe(40);
  });
});

describe("projectedMonthlyIncome", () => {
  it("averages the 3 complete months before the current one", () => {
    const divs = [
      { ticker: "A", amount: 90, pay_date: "2026-08-15" },
      { ticker: "A", amount: 120, pay_date: "2026-09-15" },
      { ticker: "A", amount: 150, pay_date: "2026-10-15" },
      { ticker: "A", amount: 999, pay_date: "2026-11-10" }, // current month ignored
    ];
    expect(projectedMonthlyIncome(divs, new Date(2026, 10, 16))).toBe(120);
  });
});

describe("goals", () => {
  it("caps progress at 100%", () => {
    expect(goalProgress(500, 1000)).toBe(0.5);
    expect(goalProgress(1500, 1000)).toBe(1);
  });
  it("computes capital still needed at current yield", () => {
    // R$100k yielding R$800/month (0.8%) → R$1000 goal needs R$125k → R$25k more
    expect(capitalNeededForGoal(1000, 800, 100000)).toBe(25000);
  });
});

describe("isAlertTriggered", () => {
  it("below fires at or under target, above at or over", () => {
    expect(isAlertTriggered("below", 10, 9.99)).toBe(true);
    expect(isAlertTriggered("below", 10, 10.01)).toBe(false);
    expect(isAlertTriggered("above", 10, 10)).toBe(true);
    expect(isAlertTriggered("above", 10, null)).toBe(false);
  });
});
