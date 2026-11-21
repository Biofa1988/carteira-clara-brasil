import { describe, expect, it } from "vitest";
import { fiiScore, isEventAlertTriggered, isIndicatorAlertTriggered, isRadarEligible, scoreLabel, SCORE_WEIGHTS } from "./fii";

describe("fiiScore", () => {
  it("weights add up to 100 (40 DY, 25 liquidez, 20 P/VP, 10 cobertura, 5 vacância)", () => {
    expect(SCORE_WEIGHTS).toEqual({ dy: 40, liquidity: 25, pvp: 20, coverage: 10, vacancy: 5 });
  });
  it("gives 100 to a fund at every top threshold", () => {
    expect(fiiScore({ dy: 12, liquidity: 5_000_000, pvp: 0.8, ffoYield: 12, vacancy: 0 })).toBe(100);
  });
  it("gives only the vacancy share when every other factor is at its floor", () => {
    expect(fiiScore({ dy: 4, liquidity: 100_000, pvp: 1.2, ffoYield: 2.4, vacancy: 0 })).toBe(5);
  });
  it("scores DY alone at half when DY is 8%", () => {
    expect(fiiScore({ dy: 8, liquidity: null, pvp: null, ffoYield: null, vacancy: 20 })).toBe(20);
  });
});

describe("scoreLabel", () => {
  it("uses the classification bands", () => {
    expect(scoreLabel(95)).toBe("Excelente");
    expect(scoreLabel(90)).toBe("Excelente");
    expect(scoreLabel(89)).toBe("Muito bom");
    expect(scoreLabel(70)).toBe("Bom");
    expect(scoreLabel(69)).toBe("Regular");
    expect(scoreLabel(60)).toBe("Regular");
    expect(scoreLabel(59)).toBe("Atenção");
  });
});

describe("isRadarEligible", () => {
  it("requires at least R$100k of daily liquidity", () => {
    const base = { price: 10, dy: 10, pvp: 0.9, ffoYield: 10, vacancy: 0 };
    expect(isRadarEligible({ ...base, liquidity: 99_999 })).toBe(false);
    expect(isRadarEligible({ ...base, liquidity: 100_000 })).toBe(true);
  });
  it("excludes outliers: DY above 20% or P/VP outside 0.50–2.00", () => {
    const base = { price: 10, dy: 10, pvp: 0.9, ffoYield: 10, vacancy: 0, liquidity: 1e6 };
    expect(isRadarEligible({ ...base, dy: 20 })).toBe(true);
    expect(isRadarEligible({ ...base, dy: 20.1 })).toBe(false);
    expect(isRadarEligible({ ...base, pvp: 0.49 })).toBe(false);
    expect(isRadarEligible({ ...base, pvp: 2.01 })).toBe(false);
  });
  it("excludes funds without distributions", () => {
    expect(isRadarEligible({ price: 10, dy: 0, pvp: 0.9, ffoYield: 10, vacancy: 0, liquidity: 1e6 })).toBe(false);
  });
});

describe("isIndicatorAlertTriggered", () => {
  it("DY alert fires when DY reaches the minimum", () => {
    expect(isIndicatorAlertTriggered("dy", "above", 10, { dy: 10 })).toBe(true);
    expect(isIndicatorAlertTriggered("dy", "above", 10, { dy: 9.9 })).toBe(false);
  });
  it("P/VP alert fires at or below the target (e.g. 0,90)", () => {
    expect(isIndicatorAlertTriggered("pvp", "below", 0.9, { pvp: 0.89 })).toBe(true);
    expect(isIndicatorAlertTriggered("pvp", "below", 0.9, { pvp: 0.91 })).toBe(false);
  });
  it("swing alert fires on a 5% move either way", () => {
    expect(isIndicatorAlertTriggered("change", "above", 5, { changePercent: -5.2 })).toBe(true);
    expect(isIndicatorAlertTriggered("change", "above", 5, { changePercent: 4.9 })).toBe(false);
  });
  it("price alert keeps its direction", () => {
    expect(isIndicatorAlertTriggered("price", "below", 100, { price: 99 })).toBe(true);
    expect(isIndicatorAlertTriggered("price", "above", 100, { price: 99 })).toBe(false);
  });
});

describe("isEventAlertTriggered", () => {
  const created = "2026-11-20T12:00:00Z"; // 20/11 09:00 in Brasília
  it("fires for an event dated on or after the alert's creation day", () => {
    expect(isEventAlertTriggered({ key: "f1", date: "2026-11-20T08:00" }, created, null)).toBe(true);
    expect(isEventAlertTriggered({ key: "d1", date: "2026-12-01" }, created, null)).toBe(true);
  });
  it("ignores events from before the alert existed", () => {
    expect(isEventAlertTriggered({ key: "f0", date: "2026-11-19T18:00" }, created, null)).toBe(false);
  });
  it("stops firing once that event is marked as seen, and fires again for the next one", () => {
    expect(isEventAlertTriggered({ key: "f1", date: "2026-11-21" }, created, "f1")).toBe(false);
    expect(isEventAlertTriggered({ key: "f2", date: "2026-11-22" }, created, "f1")).toBe(true);
  });
  it("uses Brasília time for the creation day", () => {
    // 21/11 01:00 UTC is still 20/11 in Brasília
    expect(isEventAlertTriggered({ key: "x", date: "2026-11-20" }, "2026-11-21T01:00:00Z", null)).toBe(true);
  });
  it("does nothing without an event", () => {
    expect(isEventAlertTriggered(null, created, null)).toBe(false);
  });
});
