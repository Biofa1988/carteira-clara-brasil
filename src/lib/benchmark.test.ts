import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildComparison, lastMonths, monthLabel, parseB3IndexYear, parseYahooMonthly } from "./benchmark";

const fx = (f: string) => JSON.parse(readFileSync(join(__dirname, "__fixtures__", f), "utf8"));

describe("lastMonths", () => {
  it("returns 13 months ending at the current São Paulo month", () => {
    const m = lastMonths(new Date("2026-11-20T12:00:00Z"));
    expect(m).toHaveLength(13);
    expect(m[0]).toBe("2025-11");
    expect(m[12]).toBe("2026-11");
  });
  it("uses São Paulo time at month turn", () => {
    // 01/12 02:00 UTC is still 30/11 in Brasília
    expect(lastMonths(new Date("2026-12-01T02:00:00Z"), 1)).toEqual(["2026-11"]);
  });
});

describe("parseB3IndexYear", () => {
  it("takes the last trading day of each month", () => {
    const s = parseB3IndexYear(fx("b3_ifix_2025.json"), 2025);
    expect(s.get("2025-11")).toBe(3660.41);
    expect(s.get("2025-12")).toBe(3775.31);
  });
});

describe("parseYahooMonthly", () => {
  it("uses dividend-adjusted closes and keeps the latest point of a month", () => {
    const s = parseYahooMonthly(fx("yahoo_HGLG11.json"));
    expect(s.size).toBeGreaterThan(12);
    expect(s.get("2026-11")).toBeCloseTo(141.8, 1);
  });
  it("returns an empty series for an error payload", () => {
    expect(parseYahooMonthly({ chart: { result: null } }).size).toBe(0);
  });
});

describe("buildComparison", () => {
  const months = ["2026-01", "2026-02", "2026-03"];
  const ifix = new Map([["2026-01", 3000], ["2026-02", 3030], ["2026-03", 3150]]);
  it("weights funds by current quantity and normalizes both curves to the first month", () => {
    const r = buildComparison(
      months,
      [{ ticker: "AAAA11", quantity: 10 }, { ticker: "BBBB11", quantity: 5 }],
      {
        AAAA11: new Map([["2026-01", 100], ["2026-02", 110], ["2026-03", 120]]),
        BBBB11: new Map([["2026-01", 200], ["2026-02", 200], ["2026-03", 180]]),
      },
      ifix,
    );
    // base 10×100 + 5×200 = 2000; Mar 10×120 + 5×180 = 2100 → +5%
    expect(r.points[2]!.portfolio).toBeCloseTo(0.05, 6);
    expect(r.points[1]!.ifix).toBeCloseTo(0.01, 6);
    expect(r.points[2]!.ifix).toBeCloseTo(0.05, 6);
  });
  it("leaves out funds missing any month", () => {
    const r = buildComparison(
      months,
      [{ ticker: "AAAA11", quantity: 10 }, { ticker: "NEWW11", quantity: 10 }],
      { AAAA11: new Map([["2026-01", 100], ["2026-02", 100], ["2026-03", 100]]), NEWW11: new Map([["2026-03", 10]]) },
      ifix,
    );
    expect(r.included).toEqual(["AAAA11"]);
    expect(r.excluded).toEqual(["NEWW11"]);
  });
});

describe("monthLabel", () => {
  it("formats in Portuguese", () => expect(monthLabel("2026-11")).toBe("nov/26"));
});
