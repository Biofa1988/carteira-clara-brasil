import { describe, expect, it } from "vitest";
import {
  buildPositionSync,
  dateFromFileName,
  parseB3Date,
  parseB3Number,
  parseB3Sheets,
  parseCsvRows,
  planSegmentFixes,
  resolveImportSegments,
  segmentFromMarket,
  segmentFromProductName,
  splitNewTrades,
  type B3Trade,
} from "./b3-import";

const POSITION_HEADER = [
  "Produto",
  "Instituição",
  "Conta",
  "Código de Negociação",
  "CNPJ do Fundo",
  "Código ISIN / Distribuição",
  "Tipo",
  "Administrador",
  "Quantidade",
  "Quantidade Disponível",
  "Quantidade Indisponível",
  "Motivo",
  "Preço de Fechamento",
  "Valor Atualizado",
];

const positionSheets = [
  {
    name: "Fundo de Investimento",
    rows: [
      POSITION_HEADER,
      ["BTHF11 - BTG PACTUAL REAL ESTATE HEDGE FUND FII - RESP LTDA", "XP", "1", "BTHF11", "1", "BRBTHFCTF000", "Cotas", "BTG", 700, 700, "-", "-", 8.24, 5768],
      ["HGLG11 - PÁTRIA LOG", "XP", "1", "HGLG11", "2", "BRHGLGCTF000", "Cotas", "BTG", 35, 35, "-", "-", 146.82, 5138.7],
      ["SNAG11 - SNAG FII", "XP", "1", "SNAG11", "3", "BRSNAGCTF000", "Fundo", "BTG", 95, 95, "-", "-", 9.55, 907.25],
      [null, null, null, null, null, null, null, null, null, null, null, null, null, 10906.7],
    ],
  },
];

const tradeSheets = [
  {
    name: "Movimentação",
    rows: [
      ["Movimentação"],
      [],
      ["Data do Negócio", "Tipo de Movimentação", "Mercado", "Código de Negociação", "Quantidade", "Preço", "Valor", "Taxas"],
      [new Date("2026-11-16T00:00:00Z"), "Compra", "Mercado à Vista", "HGLG11", 10, 146.82, 1468.2, 2.35],
      ["15/03/2026", "Venda", "Mercado à Vista", "MXRF11", 50, "10,05", "502,50", "0,45"],
      ["15/03/2026", "Compra", "Mercado à Vista", "PETR4", 100, 38.5, 3850, 0],
      ["16/03/2026", "Compra", "Mercado à Vista", "TAEE11", 10, 35.1, 351, 0],
    ],
  },
];

const FII_SET = new Set(["HGLG11", "MXRF11", "BTHF11"]);

describe("parseB3Sheets — posição", () => {
  it("reads quantity and closing price per FII, ignoring the total row", () => {
    const r = parseB3Sheets(positionSheets, { fileName: "posicao-2026-11-30-11-01-18.xlsx", today: "2026-12-01" });
    expect(r.format).toBe("position");
    expect(r.referenceDate).toBe("2026-11-30");
    expect(r.positions).toEqual([
      {
        ticker: "BTHF11",
        quantity: 700,
        price: 8.24,
        name: "BTHF11 - BTG PACTUAL REAL ESTATE HEDGE FUND FII - RESP LTDA",
      },
      { ticker: "HGLG11", quantity: 35, price: 146.82, name: "HGLG11 - PÁTRIA LOG" },
      { ticker: "SNAG11", quantity: 95, price: 9.55, name: "SNAG11 - SNAG FII" },
    ]);
    expect(r.ignoredAssets).toEqual([]);
  });

  it("ignores stocks even when they come first", () => {
    const stocks = {
      name: "Ações",
      rows: [
        ["Produto", "Código de Negociação", "Tipo", "Quantidade", "Preço de Fechamento"],
        ["PETROBRAS", "PETR4", "PN", 100, 38.5],
      ],
    };
    const r = parseB3Sheets([stocks, ...positionSheets], { fileName: "posicao.xlsx", today: "2026-11-30" });
    expect(r.format).toBe("position");
    expect(r.positions.map((p) => p.ticker)).toEqual(["BTHF11", "HGLG11", "SNAG11"]);
  });
});

describe("parseB3Sheets — movimentação", () => {
  it("reads buys and sells, skips non-FII codes and finds the header below title rows", () => {
    const r = parseB3Sheets(tradeSheets, {
      fileName: "movimentacao-2026-11-30.xlsx",
      today: "2026-12-01",
      knownFiiTickers: FII_SET,
    });
    expect(r.format).toBe("trades");
    expect(r.trades).toEqual([
      { ticker: "HGLG11", kind: "buy", quantity: 10, price: 146.82, fees: 2.35, trade_date: "2026-11-16" },
      { ticker: "MXRF11", kind: "sell", quantity: 50, price: 10.05, fees: 0.45, trade_date: "2026-03-15" },
    ]);
    expect(r.ignoredAssets).toEqual(["PETR4", "TAEE11"]);
  });

  it("does not import the same trade twice", () => {
    const r = parseB3Sheets(tradeSheets, { fileName: "movimentacao.xlsx", today: "2026-12-01", knownFiiTickers: FII_SET });
    const existing: B3Trade[] = [r.trades[0]!];
    const { fresh, duplicates } = splitNewTrades(r.trades, existing);
    expect(duplicates).toBe(1);
    expect(fresh).toHaveLength(1);
    expect(fresh[0]!.ticker).toBe("MXRF11");
  });
});

describe("parseB3Sheets — layout desconhecido", () => {
  it("returns an issue instead of throwing", () => {
    const r = parseB3Sheets([{ rows: [["foo", "bar"], [1, 2]] }], { fileName: "x.xlsx", today: "2026-11-30" });
    expect(r.format).toBe("unknown");
    expect(r.issues[0]).toMatch(/Layout não reconhecido/);
  });
});

describe("buildPositionSync", () => {
  const positions = [
    { ticker: "HGLG11", quantity: 35, price: 146.82 },
    { ticker: "BTHF11", quantity: 700, price: 8.24 },
    { ticker: "MXRF11", quantity: 100, price: 10 },
  ];

  it("buys the full quantity for new funds and only the difference for existing ones", () => {
    const sync = buildPositionSync(
      positions,
      [
        { ticker: "HGLG11", quantity: 20 },
        { ticker: "KNRI11", quantity: 5 },
      ],
      "2026-11-30",
    );
    expect(sync.inserts.map((t) => [t.ticker, t.quantity])).toEqual([
      ["BTHF11", 700],
      ["HGLG11", 15],
      ["MXRF11", 100],
    ]);
    expect(sync.increased).toEqual([{ ticker: "HGLG11", from: 20, to: 35 }]);
    expect(sync.absent).toEqual(["KNRI11"]);
  });

  it("is idempotent: importing the same file twice inserts nothing", () => {
    const current = positions.map((p) => ({ ticker: p.ticker, quantity: p.quantity }));
    const sync = buildPositionSync(positions, current, "2026-11-30");
    expect(sync.inserts).toEqual([]);
    expect(sync.unchanged).toEqual(["BTHF11", "HGLG11", "MXRF11"]);
  });

  it("flags funds where the app has more shares than B3 instead of selling automatically", () => {
    const sync = buildPositionSync(
      positions,
      positions.map((p) => ({ ticker: p.ticker, quantity: p.ticker === "MXRF11" ? 150 : p.quantity })),
      "2026-11-30",
    );
    expect(sync.inserts).toEqual([]);
    expect(sync.shrinks).toEqual([{ ticker: "MXRF11", current: 150, target: 100 }]);
  });
});

describe("helpers", () => {
  it("parses pt-BR and plain numbers", () => {
    expect(parseB3Number("R$ 5.768,00")).toBe(5768);
    expect(parseB3Number("8,24")).toBe(8.24);
    expect(parseB3Number("1.234")).toBe(1234);
    expect(parseB3Number(146.82)).toBe(146.82);
    expect(parseB3Number("-")).toBeNull();
    expect(parseB3Number(null)).toBeNull();
  });

  it("parses dates from cells and strings", () => {
    expect(parseB3Date(new Date("2026-11-30T00:00:00Z"))).toBe("2026-11-30");
    expect(parseB3Date("30/11/2026")).toBe("2026-11-30");
    expect(parseB3Date("2026-11-30")).toBe("2026-11-30");
    expect(parseB3Date("x")).toBeNull();
  });

  it("reads the snapshot date from the B3 file name", () => {
    expect(dateFromFileName("posicao-2026-11-30-11-01-18.xlsx", "2026-12-01")).toBe("2026-11-30");
    expect(dateFromFileName("carteira.xlsx", "2026-12-01")).toBe("2026-12-01");
  });

  it("parses CSV with quotes and semicolons", () => {
    const rows = parseCsvRows('\uFEFFa;b;c\r\n"1;2";3;"x""y"\r\n');
    expect(rows).toEqual([
      ["a", "b", "c"],
      ["1;2", "3", 'x"y'],
    ]);
  });
});

describe("segment detection", () => {
  it("maps the market segment spellings to the standard categories", () => {
    expect(segmentFromMarket("Shoppings")).toBe("Tijolo – Shopping");
    expect(segmentFromMarket("Logística")).toBe("Tijolo – Logística");
    expect(segmentFromMarket("Lajes Corporativas")).toBe("Tijolo – Lajes Corporativas");
    expect(segmentFromMarket("Papel")).toBe("Papel – CRI / Recebíveis");
    expect(segmentFromMarket("Fundo de Fundos")).toBe("Fundo de Fundos (FOF)");
    expect(segmentFromMarket("Hotel")).toBe("Tijolo – Hotéis");
    expect(segmentFromMarket("FIAGRO")).toBe("Fiagro – Agronegócio");
    expect(segmentFromMarket("Híbrido")).toBe("Híbrido / Multiestratégia");
    expect(segmentFromMarket("Residencial")).toBe("Tijolo – Residencial");
    expect(segmentFromMarket("Hospitalar")).toBe("Tijolo – Hospitalar");
    expect(segmentFromMarket("Educacional")).toBe("Tijolo – Educacional");
    expect(segmentFromMarket("Varejo")).toBe("Tijolo – Varejo");
    expect(segmentFromMarket("Desenvolvimento")).toBe("Desenvolvimento Imobiliário");
    expect(segmentFromMarket("Terras Agrícolas")).toBe("Fiagro – Terras Agrícolas");
    expect(segmentFromMarket("Renda Urbana")).toBe("Tijolo – Varejo");
    expect(segmentFromMarket(null)).toBeNull();
  });

  it("infers the type from the B3 product description", () => {
    expect(segmentFromProductName("XP LOG FDO INV IMOB - FII")).toBe("Tijolo – Logística");
    expect(segmentFromProductName("VINCI LOGÍSTICA FII RESP LIM")).toBe("Tijolo – Logística");
    expect(segmentFromProductName("XP MALLS FDO INV IMOB FII RESP LIM")).toBe("Tijolo – Shopping");
    expect(segmentFromProductName("HEDGE TOP FOFII 3 FII RESP LIM")).toBe("Fundo de Fundos (FOF)");
    expect(segmentFromProductName("FDO INV IMOB - FII HOTEL MAXINVEST RESP LIM")).toBe("Tijolo – Hotéis");
    expect(segmentFromProductName("FII REC RECEBIVEIS IMOBILIARIOS RESP LIM")).toBe("Papel – CRI / Recebíveis");
    expect(segmentFromProductName("SUNO AGRO - FIAGRO RESP LIM")).toBe("Fiagro – Agronegócio");
    expect(segmentFromProductName("FUNDO DE INVEST IMOB RIZA TERRAX RESP LIM")).toBe("Fiagro – Agronegócio");
    expect(segmentFromProductName("FDO INV IMOB - FIAGRO TERRAS AGRICOLAS RESP LIM")).toBe("Fiagro – Terras Agrícolas");
    expect(segmentFromProductName("FII HOSPITAL DA CRUZ RESP LIM")).toBe("Tijolo – Hospitalar");
    expect(segmentFromProductName("FDO INV IMOB EDUCACIONAL RESP LIM")).toBe("Tijolo – Educacional");
    expect(segmentFromProductName("FII VAREJO RESP LIM")).toBe("Tijolo – Varejo");
  });

  it("leaves ambiguous descriptions to the market segment", () => {
    expect(segmentFromProductName("BTG PACTUAL REAL ESTATE HEDGE FUND FII - RESP LTDA")).toBeNull();
    expect(segmentFromProductName("KINEA RENDA IMOBILIÁRIA FDO INV IMOB RESP LIM")).toBeNull();
    expect(segmentFromProductName(null)).toBeNull();
  });

  it("resolves imported segments: market first, then product name, then Outros", () => {
    const segments = resolveImportSegments(
      {
        format: "position",
        trades: [],
        positions: [
          { ticker: "BTHF11", quantity: 700, price: 8.24, name: "BTG PACTUAL REAL ESTATE HEDGE FUND FII" },
          { ticker: "XPML11", quantity: 10, price: 90.25, name: "XP MALLS FDO INV IMOB FII" },
          { ticker: "SNAG11", quantity: 95, price: 9.55, name: "SUNO AGRO - FIAGRO RESP LIM" },
          { ticker: "IRIM11", quantity: 7, price: 59.4, name: "IRIDIUM FUNDO DE INVESTIMENTO IMOBILIARIO" },
          { ticker: "KNRI11", quantity: 6, price: 151.72, name: "KINEA RENDA IMOBILIARIA" },
        ],
        referenceDate: "2026-11-30",
        ignoredAssets: [],
        issues: [],
        sheet: "Fundo de Investimento",
      },
      [
        { ticker: "BTHF11", segment: "Híbrido" },
        { ticker: "KNRI11", segment: "Lajes Corporativas" },
      ],
    );
    expect(segments).toEqual({
      BTHF11: "Híbrido / Multiestratégia",
      XPML11: "Tijolo – Shopping",
      SNAG11: "Fiagro – Agronegócio",
      IRIM11: "Papel – CRI / Recebíveis",
      KNRI11: "Tijolo – Lajes Corporativas",
    });
  });

  it("rewrites legacy labels and fills funds still marked Outros", () => {
    const fixes = planSegmentFixes(
      [
        { ticker: "HGLG11", segment: "Outros" },
        { ticker: "XPML11", segment: "Shoppings" },
        { ticker: "BTHF11", segment: null },
        { ticker: "SNAG11" },
        { ticker: "KNRI11", segment: "Tijolo – Lajes Corporativas" },
      ],
      {
        HGLG11: "Tijolo – Logística",
        XPML11: "Shoppings",
        BTHF11: "Outros",
        SNAG11: "Fiagro – Agronegócio",
        KNRI11: "Tijolo – Lajes Corporativas",
      },
    );
    expect(fixes).toEqual([
      { ticker: "HGLG11", segment: "Tijolo – Logística" },
      { ticker: "SNAG11", segment: "Fiagro – Agronegócio" },
      { ticker: "XPML11", segment: "Tijolo – Shopping" },
    ]);
  });
});
