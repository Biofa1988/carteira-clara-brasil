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

import {
  buildB3TradesCsv,
  buildPositionsCsv,
  isB3Open,
  quoteRefreshMs,
} from "./fii";

describe("B3 market hours (Brasília time)", () => {
  it("is open on a weekday at 16:41 BRT and refreshes every minute", () => {
    const now = new Date("2026-11-17T19:41:00Z"); // Tue 16:41 BRT
    expect(isB3Open(now)).toBe(true);
    expect(quoteRefreshMs(now)).toBe(60_000);
  });
  it("is closed before 10:00 BRT, after 18:00 BRT and on weekends", () => {
    expect(isB3Open(new Date("2026-11-17T12:59:00Z"))).toBe(false); // 09:59 BRT
    expect(isB3Open(new Date("2026-11-17T21:00:00Z"))).toBe(false); // 18:00 BRT
    expect(isB3Open(new Date("2026-11-21T15:00:00Z"))).toBe(false); // Saturday
    expect(quoteRefreshMs(new Date("2026-11-21T15:00:00Z"))).toBe(900_000);
  });
});

describe("B3 CSV export", () => {
  it("exports held positions with quantity and average price in pt-BR CSV format", () => {
    const csv = buildPositionsCsv([
      {
        ticker: "mxrf11",
        segment: "Papel (recebíveis)",
        quantity: 200,
        avgPrice: 11.05,
        invested: 2210,
        price: 10.5,
        marketValue: 2100,
        gain: -110,
        dividends12m: 240.5,
      },
      {
        ticker: "HGLG11",
        segment: "Logística",
        quantity: 0,
        avgPrice: 0,
        invested: 0,
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe(
      "Código de Negociação;Segmento;Quantidade;Preço Médio;Valor Investido;Cotação Atual;Valor Atualizado;Resultado;Proventos 12m",
    );
    expect(lines[1]).toBe(
      "MXRF11;Papel (recebíveis);200;11,05;2210,00;10,50;2100,00;-110,00;240,50",
    );
  });

  it("exports transactions in B3 negotiation CSV layout ordered newest first", () => {
    const csv = buildB3TradesCsv([
      { ticker: "mxrf11", kind: "buy", quantity: 100, price: 10, fees: 0, trade_date: "2026-01-02" },
      { ticker: "HGLG11", kind: "sell", quantity: 4, price: 160.5, fees: 1.25, trade_date: "2026-03-15" },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe(
      "Data do Negócio;Tipo de Movimentação;Mercado;Código de Negociação;Quantidade;Preço;Taxas;Valor",
    );
    expect(lines[1]).toBe("15/03/2026;Venda;Mercado à Vista;HGLG11;4;160,50;1,25;642,00");
    expect(lines[2]).toBe("02/01/2026;Compra;Mercado à Vista;MXRF11;100;10,00;0,00;1000,00");
  });
});
