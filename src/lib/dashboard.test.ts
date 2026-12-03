import { describe, expect, it } from "vitest";
import {
  dividendYield,
  investedAt,
  monthEnd,
  periodMonths,
  periodReturn,
  portfolioHistory,
} from "./dashboard";
import type { TxInput } from "./fii";

const tx = (over: Partial<TxInput>): TxInput => ({
  ticker: "HGLG11",
  kind: "buy",
  quantity: 100,
  price: 10,
  fees: 0,
  trade_date: "2026-01-10",
  ...over,
});

describe("periodMonths", () => {
  it("returns the last N months ending at the current one", () => {
    expect(periodMonths(3, new Date(2026, 11, 15))).toEqual(["2026-10", "2026-11", "2026-12"]);
  });

  it("crosses the year boundary", () => {
    expect(periodMonths(3, new Date(2026, 1, 5))).toEqual(["2025-12", "2026-01", "2026-02"]);
  });

  it("returns 12 months for the default window", () => {
    expect(periodMonths(12, new Date(2026, 11, 1))).toHaveLength(12);
    expect(periodMonths(12, new Date(2026, 11, 1))[0]).toBe("2026-01");
  });
});

describe("monthEnd", () => {
  it("handles 30 and 31 day months", () => {
    expect(monthEnd("2026-01")).toBe("2026-01-31");
    expect(monthEnd("2026-04")).toBe("2026-04-30");
  });

  it("handles leap and non-leap Februaries", () => {
    expect(monthEnd("2024-02")).toBe("2024-02-29");
    expect(monthEnd("2026-02")).toBe("2026-02-28");
  });
});

describe("investedAt", () => {
  it("uses only the transactions up to the end of the month", () => {
    const txs = [tx({ trade_date: "2026-01-10" }), tx({ trade_date: "2026-03-05", price: 12 })];
    expect(investedAt(txs, "2026-01")).toBe(1000);
    expect(investedAt(txs, "2026-02")).toBe(1000);
    expect(investedAt(txs, "2026-03")).toBe(2200);
  });

  it("drops the cost of sold units", () => {
    const txs = [tx({}), tx({ trade_date: "2026-03-10", kind: "sell", quantity: 50, price: 12 })];
    expect(investedAt(txs, "2026-03")).toBe(500);
  });
});

describe("portfolioHistory", () => {
  const txs = [tx({ ticker: "HGLG11", trade_date: "2026-01-10" })];
  const closes = { HGLG11: { "2026-01": 11, "2026-02": 12 } };

  it("values the position with the real close of each month", () => {
    const h = portfolioHistory(["2026-01", "2026-02"], txs, closes);
    expect(h[0]!.marketValue).toBe(1100);
    expect(h[1]!.marketValue).toBe(1200);
    expect(h[0]!.invested).toBe(1000);
    expect(h[1]!.total).toBe(1);
    expect(h[1]!.covered).toBe(1);
  });

  it("marks a month without close as null instead of inventing a value", () => {
    const h = portfolioHistory(["2026-03"], txs, closes);
    expect(h[0]!.marketValue).toBeNull();
    expect(h[0]!.covered).toBe(0);
    expect(h[0]!.total).toBe(1);
    expect(h[0]!.invested).toBe(1000);
  });

  it("values only the quantity held at each month end (buys and sells)", () => {
    const withSell = [
      tx({ ticker: "HGLG11", trade_date: "2026-01-10" }),
      tx({ ticker: "HGLG11", trade_date: "2026-02-10", kind: "sell", quantity: 40, price: 12 }),
    ];
    const h = portfolioHistory(["2026-01", "2026-02"], withSell, closes);
    expect(h[0]!.marketValue).toBe(1100);
    expect(h[1]!.marketValue).toBe(60 * 12);
  });

  it("keeps the invested line even when no fund has a close", () => {
    const h = portfolioHistory(["2026-01"], txs, {});
    expect(h[0]!.marketValue).toBeNull();
    expect(h[0]!.invested).toBe(1000);
  });
});

describe("periodReturn", () => {
  const base = { invested: 1000, covered: 1, total: 1 };

  it("computes the change between the first and last valid months", () => {
    const r = periodReturn([
      { ...base, month: "2026-01", marketValue: 1000 },
      { ...base, month: "2026-02", marketValue: 1200 },
    ]);
    expect(r.change).toBe(200);
    expect(r.pct).toBeCloseTo(0.2, 6);
    expect(r.from).toBe("2026-01");
    expect(r.to).toBe("2026-02");
  });

  it("skips leading months without prices", () => {
    const r = periodReturn([
      { ...base, month: "2026-01", marketValue: null },
      { ...base, month: "2026-02", marketValue: 1000 },
      { ...base, month: "2026-03", marketValue: 1100 },
    ]);
    expect(r.from).toBe("2026-02");
    expect(r.pct).toBeCloseTo(0.1, 6);
  });

  it("returns nulls when there is not enough history", () => {
    const r = periodReturn([{ ...base, month: "2026-01", marketValue: 1000 }]);
    expect(r.change).toBeNull();
    expect(r.pct).toBeNull();
  });
});

describe("dividendYield", () => {
  it("is the 12m income over the current market value", () => {
    expect(dividendYield(1200, 20_000)).toBeCloseTo(0.06, 6);
  });

  it("does not divide by zero", () => {
    expect(dividendYield(1200, 0)).toBe(0);
  });
});
