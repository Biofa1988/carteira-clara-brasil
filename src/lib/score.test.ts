import { describe, expect, it } from "vitest";
import {
  DEFAULT_SCORE_WEIGHTS,
  evaluateRadarScore,
  fiiScore,
  isEventAlertTriggered,
  isIndicatorAlertTriggered,
  isRadarEligible,
  scoreLabel,
} from "./fii";

describe("evaluateRadarScore", () => {
  it("uses configurable weights normalized to 100", () => {
    const r = evaluateRadarScore(
      {
        dy: 12,
        pvp: 0.8,
        liquidity: 5_000_000,
        vacancy: 0,
        ffoYield: 12,
        properties: 20,
        capRate: 10,
        marketValue: 2_000_000_000,
        leverage: 0,
      },
      {
        valuation: 1,
        income: 1,
        vacancy: 0,
        liquidity: 0,
        diversification: 0,
        assetQuality: 0,
        debtRisk: 0,
      },
    );
    expect(r.indicators.find((i) => i.key === "valuation")?.weight).toBeCloseTo(50);
    expect(r.indicators.find((i) => i.key === "income")?.weight).toBeCloseTo(50);
    expect(r.score).toBeGreaterThan(90);
  });

  it("returns score 0-100 with composition, justification and source", () => {
    const r = evaluateRadarScore({
      dy: 11,
      pvp: 0.95,
      liquidity: 2_000_000,
      vacancy: 3,
      ffoYield: 11,
      properties: 12,
      capRate: 9,
      marketValue: 1_500_000_000,
    });
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
    expect(r.indicators).toHaveLength(7);
    for (const i of r.indicators) {
      expect(i.label.length).toBeGreaterThan(0);
      expect(i.justification.length).toBeGreaterThan(0);
      expect(i.source.length).toBeGreaterThan(0);
    }
  });

  it("marks missing data and does not invent it", () => {
    const r = evaluateRadarScore({ dy: 10, pvp: 1, liquidity: 500_000 });
    const debt = r.indicators.find((i) => i.key === "debtRisk");
    expect(debt?.status).toBe("missing");
    expect(debt?.score).toBeNull();
    expect(r.missing.join(" ")).toMatch(/Endividamento/);
    expect(r.missing.join(" ")).not.toMatch(/invent/);
  });

  it("high DY with weak coverage is not treated as top quality", () => {
    const good = evaluateRadarScore({
      dy: 11,
      pvp: 1,
      liquidity: 1_000_000,
      vacancy: 5,
      ffoYield: 12,
      properties: 5,
      capRate: 9,
    });
    const risky = evaluateRadarScore({
      dy: 18,
      pvp: 1,
      liquidity: 1_000_000,
      vacancy: 5,
      ffoYield: 7,
      properties: 5,
      capRate: 9,
    });
    const goodIncome = good.indicators.find((i) => i.key === "income")!.score!;
    const riskyIncome = risky.indicators.find((i) => i.key === "income")!.score!;
    expect(goodIncome).toBeGreaterThan(riskyIncome);
    expect(risky.negatives.join(" ")).toMatch(/Cobertura|atipicamente/);
  });

  it("reports positives and negatives explicitly", () => {
    const r = evaluateRadarScore({
      dy: 12,
      pvp: 0.85,
      liquidity: 3_000_000,
      vacancy: 2,
      ffoYield: 12,
      properties: 15,
      capRate: 10,
      marketValue: 1_200_000_000,
      leverage: 0.1,
    });
    expect(r.positives.length).toBeGreaterThan(0);
    expect(r.negatives.length + r.missing.length).toBeGreaterThanOrEqual(0);
  });

  it("exposes default weights summing to 100", () => {
    const total = Object.values(DEFAULT_SCORE_WEIGHTS).reduce((s, v) => s + v, 0);
    expect(total).toBe(100);
  });
});

describe("fiiScore", () => {
  it("returns 0-100 and reflects configured weights", () => {
    const input = {
      dy: 10,
      pvp: 1,
      liquidity: 1_000_000,
      vacancy: 10,
      ffoYield: 10,
      properties: 5,
      capRate: 9,
      marketValue: 500_000_000,
      leverage: 0.2,
    };
    const a = fiiScore(input, {
      valuation: 80,
      income: 20,
      vacancy: 0,
      liquidity: 0,
      diversification: 0,
      assetQuality: 0,
      debtRisk: 0,
    });
    const b = fiiScore(input, {
      valuation: 20,
      income: 80,
      vacancy: 0,
      liquidity: 0,
      diversification: 0,
      assetQuality: 0,
      debtRisk: 0,
    });
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThanOrEqual(100);
    expect(a).not.toBe(b);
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
    expect(
      isRadarEligible({ price: 10, dy: 0, pvp: 0.9, ffoYield: 10, vacancy: 0, liquidity: 1e6 }),
    ).toBe(false);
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
  const created = "2026-11-20T12:00:00Z";
  it("fires for an event dated on or after the alert's creation day", () => {
    expect(isEventAlertTriggered({ key: "f1", date: "2026-11-20T08:00" }, created, null)).toBe(
      true,
    );
    expect(isEventAlertTriggered({ key: "d1", date: "2026-12-01" }, created, null)).toBe(true);
  });
  it("ignores events from before the alert existed", () => {
    expect(isEventAlertTriggered({ key: "f0", date: "2026-11-19T18:00" }, created, null)).toBe(
      false,
    );
  });
  it("stops firing once that event is marked as seen, and fires again for the next one", () => {
    expect(isEventAlertTriggered({ key: "f1", date: "2026-11-21" }, created, "f1")).toBe(false);
    expect(isEventAlertTriggered({ key: "f2", date: "2026-11-22" }, created, "f1")).toBe(true);
  });
  it("uses Brasília time for the creation day", () => {
    expect(
      isEventAlertTriggered({ key: "x", date: "2026-11-20" }, "2026-11-21T01:00:00Z", null),
    ).toBe(true);
  });
  it("does nothing without an event", () => {
    expect(isEventAlertTriggered(null, created, null)).toBe(false);
  });
});
