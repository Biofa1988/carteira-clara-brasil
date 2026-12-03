import { describe, expect, it } from "vitest";
import { concentrationBySegment, monthlyChange, pct, variationFlags } from "./assistant-context";

describe("pct", () => {
  it("returns the share of the total", () => {
    expect(pct(25, 200)).toBe(12.5);
    expect(pct(200, 200)).toBe(100);
  });

  it("returns 0 when there is no total", () => {
    expect(pct(10, 0)).toBe(0);
  });
});

describe("variationFlags", () => {
  it("is empty when the snapshot has no red flag", () => {
    expect(
      variationFlags({ dy_12m: 8, pvp: 1, vacancia: 5, liquidez_diaria: 1_000_000, ffo_yield: 9 }),
    ).toEqual([]);
  });

  it("flags a high DY as worth checking", () => {
    const flags = variationFlags({
      dy_12m: 18,
      pvp: 1,
      vacancia: 5,
      liquidez_diaria: 1_000_000,
      ffo_yield: 12,
    });
    expect(flags.join(" ")).toMatch(/DY 12m acima de 15%/);
  });

  it("flags weak FFO coverage without claiming a trend", () => {
    const flags = variationFlags({
      dy_12m: 12,
      pvp: 1,
      vacancia: 5,
      liquidez_diaria: 1_000_000,
      ffo_yield: 9,
    });
    expect(flags.join(" ")).toMatch(/Cobertura FFO\/DY abaixo de 1,00/);
  });

  it("flags P/VP premium and discount", () => {
    expect(
      variationFlags({ dy_12m: 8, pvp: 1.2, vacancia: 0, liquidez_diaria: 1e6, ffo_yield: 9 }).join(
        " ",
      ),
    ).toMatch(/prêmio/);
    expect(
      variationFlags({ dy_12m: 8, pvp: 0.7, vacancia: 0, liquidez_diaria: 1e6, ffo_yield: 9 }).join(
        " ",
      ),
    ).toMatch(/desconto/);
  });

  it("flags high vacancy and low liquidity", () => {
    const flags = variationFlags({
      dy_12m: 8,
      pvp: 1,
      vacancia: 12,
      liquidez_diaria: 150_000,
      ffo_yield: 9,
    });
    expect(flags.join(" ")).toMatch(/Vacância acima de 10%/);
    expect(flags.join(" ")).toMatch(/Liquidez diária abaixo de R\$ 200 mil/);
  });

  it("ignores missing indicators instead of guessing", () => {
    expect(
      variationFlags({
        dy_12m: null,
        pvp: null,
        vacancia: null,
        liquidez_diaria: null,
        ffo_yield: null,
      }),
    ).toEqual([]);
  });
});

describe("monthlyChange", () => {
  const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"].map(
    (month, i) => ({
      month,
      total: (i + 1) * 100,
    }),
  );

  it("keeps only the last 6 months", () => {
    const out = monthlyChange(months);
    expect(out).toHaveLength(6);
    expect(out[0]!.month).toBe("2026-02");
  });

  it("compares each month with the previous one", () => {
    const out = monthlyChange(months);
    expect(out[0]!.variacao_vs_mes_anterior).toBeNull();
    expect(out[1]!.variacao_vs_mes_anterior).toBe(100);
    expect(out[1]!.variacao_pct_vs_mes_anterior).toBe(50);
  });
});

describe("concentrationBySegment", () => {
  it("groups by segment, sums value and sorts the biggest first", () => {
    const out = concentrationBySegment([
      { segmento: "Tijolo – Logística", valor: 600, investido: 500 },
      { segmento: "Papel – CRI / Recebíveis", valor: 300, investido: 280 },
      { segmento: "Tijolo – Logística", valor: 100, investido: 90 },
    ]);
    expect(out[0]!.segmento).toBe("Tijolo – Logística");
    expect(out[0]!.valor).toBe(700);
    expect(out[0]!.ativos).toBe(2);
    expect(out[0]!.pct_valor).toBe(70);
    expect(out[1]!.pct_valor).toBe(30);
  });

  it("puts funds without a segment under Não classificado", () => {
    const out = concentrationBySegment([{ segmento: null, valor: 100, investido: 100 }]);
    expect(out[0]!.segmento).toBe("Não classificado");
    expect(out[0]!.pct_valor).toBe(100);
  });

  it("does not divide by zero on an empty portfolio", () => {
    expect(concentrationBySegment([])).toEqual([]);
  });
});
