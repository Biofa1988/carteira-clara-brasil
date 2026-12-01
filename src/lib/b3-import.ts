// Pure parsers for B3 "Área do Investidor" Excel/CSV exports (positions and trade history).
// No I/O — covered by b3-import.test.ts. UI only reads the file and sends the result to Supabase.

import { round2, segmentFromText, type TxKind } from "./fii";

export type B3Cell = string | number | boolean | Date | null | undefined;

export interface B3Sheet {
  name?: string | undefined;
  rows: B3Cell[][];
}

export interface B3Trade {
  ticker: string;
  kind: TxKind;
  quantity: number;
  price: number;
  fees: number;
  trade_date: string; // YYYY-MM-DD
  /** Product description from the B3 file ("HGLG11 - CSHG LOGISTICA FII"). */
  name?: string | undefined;
}

export interface B3Position {
  ticker: string;
  quantity: number;
  price: number;
  /** Product description from the B3 file, used to infer the fund segment. */
  name?: string | undefined;
}

export type B3Format = "trades" | "position" | "unknown";

export interface B3ParseResult {
  format: B3Format;
  /** Trades when format is "trades" (B3 "Movimentação"). */
  trades: B3Trade[];
  /** Current positions when format is "position" (B3 "Posição"). */
  positions: B3Position[];
  /** Snapshot date for positions, taken from the file name (`posicao-YYYY-MM-DD...`). */
  referenceDate: string;
  /** Codes skipped because they are not FIIs (stocks, ETFs, units...). */
  ignoredAssets: string[];
  issues: string[];
  sheet: string | null;
}

const HEADER_SCAN_ROWS = 25;

function norm(v: B3Cell): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function isoFromDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/** Accepts Date cells, "dd/mm/yyyy" and ISO dates. */
export function parseB3Date(v: B3Cell): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : isoFromDate(v);
  const s = String(v ?? "");
  const br = s.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return null;
}

/** Accepts numeric cells and pt-BR strings such as "R$ 1.234,56". */
export function parseB3Number(v: B3Cell): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "boolean" || v instanceof Date) return null;
  const s = String(v).replace(/R\$/gi, "").replace(/[\s\u00a0]/g, "");
  if (s === "" || s === "-") return null;
  const negative = s.startsWith("-");
  const body = s.replace(/^[+-]/, "");
  let n: number;
  if (body.includes(",")) {
    n = Number(body.replace(/\./g, "").replace(",", "."));
  } else if (/^\d{1,3}(\.\d{3})+$/.test(body)) {
    n = Number(body.replace(/\./g, ""));
  } else {
    n = Number(body);
  }
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/** B3 FII codes always end in 11 (stocks are like PETR4/VALE3, units like TAEE11 are filtered by the preview). */
export function isFiiCode(ticker: string): boolean {
  return /^[A-Z]{4}11$/.test(ticker);
}

// ---------- Segment (asset type) detection ----------

/** Maps a market segment (Fundamentus/B3) to one of the standard categories; null when unknown. */
export function segmentFromMarket(raw: string | null | undefined): string | null {
  return segmentFromText(raw);
}

/**
 * Infers the fund type from the B3 product description, e.g.
 * "XP MALLS FDO INV IMOB FII" → Tijolo – Shopping, "SUNO AGRO - FIAGRO" → Fiagro – Agronegócio.
 * Ambiguous names (real estate hedge funds, "renda imobiliária") return null so the
 * market segment wins instead of guessing.
 */
export function segmentFromProductName(raw: string | null | undefined): string | null {
  const n = norm(raw);
  if (!n) return null;
  if (n.includes("terras agricolas") || n.includes("terra agricola") || n.includes("farmland"))
    return "Fiagro – Terras Agrícolas";
  if (n.includes("logistic") || /\blog\b/.test(n)) return "Tijolo – Logística";
  if (n.includes("mall") || n.includes("shopping")) return "Tijolo – Shopping";
  if (n.includes("laje") || n.includes("corporativ")) return "Tijolo – Lajes Corporativas";
  if (n.includes("papel") || n.includes("recebiv") || n.includes("credito") || n.includes("iridium"))
    return "Papel – CRI / Recebíveis";
  if (n.includes("fof") || n.includes("fundo de fundo") || n.includes("hedge top")) return "Fundo de Fundos (FOF)";
  if (n.includes("hotel")) return "Tijolo – Hotéis";
  if (n.includes("hospital") || n.includes("saude")) return "Tijolo – Hospitalar";
  if (n.includes("educac")) return "Tijolo – Educacional";
  if (n.includes("residencial")) return "Tijolo – Residencial";
  if (n.includes("varejo") || n.includes("urbana") || n.includes("urban")) return "Tijolo – Varejo";
  if (n.includes("desenvolv") || n.includes("incorpora")) return "Desenvolvimento Imobiliário";
  if (n.includes("agro") || n.includes("terrax") || n.includes("rural")) return "Fiagro – Agronegócio";
  if (n.includes("hibrido") || n.includes("misto")) return "Híbrido / Multiestratégia";
  return null;
}

export interface SegmentSource {
  ticker: string;
  segment: string | null;
}

/**
 * Segment for every ticker in a parsed file: the market segment wins, then the B3
 * product name, then "Outros". Used to create the `assets` rows on import.
 */
export function resolveImportSegments(result: B3ParseResult, market: SegmentSource[]): Record<string, string> {
  const fromMarket = new Map<string, string>();
  for (const m of market) {
    const seg = segmentFromMarket(m.segment);
    if (seg) fromMarket.set(m.ticker.toUpperCase(), seg);
  }
  const out: Record<string, string> = {};
  const add = (ticker: string, product?: string | undefined) => {
    if (out[ticker]) return;
    out[ticker] = fromMarket.get(ticker) ?? segmentFromProductName(product) ?? "Outros";
  };
  for (const p of result.positions) add(p.ticker, p.name);
  for (const t of result.trades) add(t.ticker, t.name);
  return out;
}

/**
 * Brings stored assets to the standard categories: legacy spellings from older versions are rewritten,
 * and funds still unknown ("Outros") take the type informed by the file or market data. Categories the
 * user already chose are kept. Returns only rows that actually change.
 */
export function planSegmentFixes(
  current: { ticker: string; segment?: string | null }[],
  desired: Record<string, string>,
): { ticker: string; segment: string }[] {
  const seen = new Set<string>();
  const out: { ticker: string; segment: string }[] = [];
  for (const p of current) {
    const ticker = p.ticker.toUpperCase();
    if (seen.has(ticker)) continue;
    seen.add(ticker);
    const stored = (p.segment ?? "").trim();
    const known = segmentFromText(stored);
    const base = known && known !== "Outros" ? known : null;
    const target = base ?? segmentFromText(desired[ticker]);
    if (!target || target === "Outros" || target === stored) continue;
    out.push({ ticker, segment: target });
  }
  return out.sort((a, b) => a.ticker.localeCompare(b.ticker));
}

function tickerOf(v: B3Cell): string | null {
  const m = String(v ?? "")
    .toUpperCase()
    .match(/[A-Z]{4}\d{1,2}[A-Z]?/);
  return m ? m[0] : null;
}

function kindOf(v: B3Cell): TxKind | null {
  const s = norm(v);
  if (s.startsWith("compra")) return "buy";
  if (s.startsWith("venda")) return "sell";
  return null;
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

/** Reference date from a B3 file name such as "posicao-2026-11-30-11-01-18.xlsx". */
export function dateFromFileName(fileName: string, fallback: string): string {
  const iso = fileName.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = fileName.match(/(\d{2})-(\d{2})-(\d{4})/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return fallback;
}

interface Columns {
  ticker: number;
  quantity: number;
  price: number;
  kind: number;
  date: number;
  fees: number;
  type: number;
  name: number;
}

function findColumn(headers: string[], test: (h: string) => boolean): number {
  return headers.findIndex(test);
}

function findHeader(rows: B3Cell[][]): { index: number; cols: Columns; format: B3Format } | null {
  for (let i = 0; i < Math.min(rows.length, HEADER_SCAN_ROWS); i++) {
    const headers = (rows[i] ?? []).map(norm);
    const ticker = findColumn(headers, (h) => h === "codigo de negociacao" || h === "ativo" || h === "ticker" || h === "papel" || h === "codigo");
    const quantity = findColumn(headers, (h) => h === "quantidade" || h === "qtd" || h === "quantidade disponivel");
    const avgPrice = findColumn(headers, (h) => h.includes("preco medio"));
    const closePrice = findColumn(headers, (h) => h.includes("preco de fechamento"));
    const unitPrice = findColumn(
      headers,
      (h) => h === "preco" || h.startsWith("preco unit") || h.includes("preco de negociacao") || h.startsWith("preco r"),
    );
    const price = unitPrice >= 0 ? unitPrice : avgPrice >= 0 ? avgPrice : closePrice;
    if (ticker < 0 || quantity < 0 || price < 0) continue;

    const kind = findColumn(headers, (h) => h.includes("tipo de movimentacao") || h === "operacao" || h === "movimentacao");
    const date = findColumn(headers, (h) => h.includes("data do negocio") || h.includes("data da operacao") || h === "data" || h.includes("data do pregao"));
    const fees = findColumn(headers, (h) => h === "taxas" || h === "taxa" || h === "custos" || h === "corretagem" || h.includes("emolumentos"));
    const type = findColumn(headers, (h) => h === "tipo");
    const name = findColumn(headers, (h) => h === "produto" || h === "nome" || h === "descricao");
    const format: B3Format = kind >= 0 && date >= 0 ? "trades" : "position";
    return { index: i, cols: { ticker, quantity, price, kind, date, fees, type, name }, format };
  }
  return null;
}

/** Detects the export type from the sheets and parses the rows. First sheet with usable rows wins. */
export function parseB3Sheets(
  sheets: B3Sheet[],
  opts: { fileName: string; today: string; maxIssues?: number; knownFiiTickers?: ReadonlySet<string> },
): B3ParseResult {
  const maxIssues = opts.maxIssues ?? 5;
  const referenceDate = dateFromFileName(opts.fileName, opts.today);
  const empty = (): B3ParseResult => ({
    format: "unknown",
    trades: [],
    positions: [],
    referenceDate,
    ignoredAssets: [],
    issues: [],
    sheet: null,
  });

  const isFund = (ticker: string) =>
    opts.knownFiiTickers ? opts.knownFiiTickers.has(ticker) : isFiiCode(ticker);

  let fallback: B3ParseResult | null = null;

  for (const sheet of sheets) {
    const header = findHeader(sheet.rows);
    if (!header) continue;
    const parsed = empty();
    parsed.format = header.format;
    parsed.sheet = sheet.name ?? null;
    const { cols } = header;
    const ignored = new Set<string>();

    for (let i = header.index + 1; i < sheet.rows.length; i++) {
      const row = sheet.rows[i] ?? [];
      if (row.every((c) => c == null || c === "")) continue;
      const ticker = tickerOf(row[cols.ticker]);
      if (!ticker) continue;

      // A "Tipo" column distinguishes fund shares ("Cotas", "Fundo") from stocks in the same workbook.
      if (header.format === "position" && cols.type >= 0) {
        const type = norm(row[cols.type]);
        const isFundType = type === "" || type === "cotas" || type === "cota" || type === "fundo" || type === "fundos";
        if (!isFundType) {
          ignored.add(ticker);
          continue;
        }
      }
      if (!isFund(ticker)) {
        ignored.add(ticker);
        continue;
      }

      const quantity = parseB3Number(row[cols.quantity]);
      const price = parseB3Number(row[cols.price]);
      const product = cols.name >= 0 ? String(row[cols.name] ?? "").trim() : "";

      if (header.format === "trades") {
        const kind = kindOf(row[cols.kind]);
        const tradeDate = parseB3Date(row[cols.date]);
        if (!kind || !tradeDate || quantity == null || price == null || quantity === 0 || price < 0) {
          if (parsed.issues.length < maxIssues) {
            parsed.issues.push(`Linha ${i + 1} ignorada: data, tipo, quantidade ou preço inválido.`);
          }
          continue;
        }
        parsed.trades.push({
          ticker,
          kind,
          quantity: round4(Math.abs(quantity)),
          price: round4(Math.abs(price)),
          fees: round2(Math.abs(parseB3Number(row[cols.fees]) ?? 0)),
          trade_date: tradeDate,
          ...(product ? { name: product } : {}),
        });
      } else {
        if (quantity == null || quantity <= 0) continue;
        if (price == null || price < 0) {
          if (parsed.issues.length < maxIssues) parsed.issues.push(`${ticker}: sem preço de fechamento na planilha.`);
          continue;
        }
        parsed.positions.push({
          ticker,
          quantity: round4(quantity),
          price: round4(price),
          ...(product ? { name: product } : {}),
        });
      }
    }

    parsed.ignoredAssets = [...ignored].sort();
    if (parsed.trades.length > 0 || parsed.positions.length > 0) return parsed;
    fallback ??= parsed;
  }

  if (fallback) return fallback;

  const unknown = empty();
  unknown.issues.push(
    "Layout não reconhecido. Use a planilha de Posição ou de Movimentação exportada da Área do Investidor da B3.",
  );
  return unknown;
}

export function tradeKey(t: B3Trade): string {
  return [t.ticker, t.kind, t.quantity.toFixed(4), t.price.toFixed(4), t.fees.toFixed(2), t.trade_date].join("|");
}

/** Splits the parsed trades into new ones and rows already present in the portfolio. */
export function splitNewTrades(trades: B3Trade[], existing: B3Trade[]): { fresh: B3Trade[]; duplicates: number } {
  const seen = new Set(existing.map(tradeKey));
  const fresh: B3Trade[] = [];
  let duplicates = 0;
  for (const t of [...trades].sort((a, b) => a.trade_date.localeCompare(b.trade_date))) {
    const key = tradeKey(t);
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    fresh.push(t);
  }
  return { fresh, duplicates };
}

export interface PositionSync {
  /** Buys that make the portfolio quantity match the B3 snapshot. */
  inserts: B3Trade[];
  unchanged: string[];
  increased: { ticker: string; from: number; to: number }[];
  /** Funds where the app has more shares than B3 — needs manual review, nothing is imported. */
  shrinks: { ticker: string; current: number; target: number }[];
  /** Funds in the portfolio that are not in the B3 file (possibly sold). */
  absent: string[];
}

/**
 * Idempotent import of a position snapshot: only the missing quantity of each fund is bought, using
 * the closing price as cost. Funds already matching are untouched, so importing the same file twice
 * changes nothing.
 */
export function buildPositionSync(
  positions: B3Position[],
  current: { ticker: string; quantity: number }[],
  tradeDate: string,
): PositionSync {
  const held = new Map(current.map((p) => [p.ticker.toUpperCase(), Number(p.quantity)]));
  const targets = new Set(positions.map((p) => p.ticker));
  const out: PositionSync = { inserts: [], unchanged: [], increased: [], shrinks: [], absent: [] };

  for (const fund of [...positions].sort((a, b) => a.ticker.localeCompare(b.ticker))) {
    const have = round4(held.get(fund.ticker) ?? 0);
    const diff = round4(fund.quantity - have);
    if (diff > 0) {
      out.inserts.push({
        ticker: fund.ticker,
        kind: "buy",
        quantity: diff,
        price: fund.price,
        fees: 0,
        trade_date: tradeDate,
      });
      if (have > 0) out.increased.push({ ticker: fund.ticker, from: have, to: fund.quantity });
    } else if (diff < 0) {
      out.shrinks.push({ ticker: fund.ticker, current: have, target: fund.quantity });
    } else {
      out.unchanged.push(fund.ticker);
    }
  }

  for (const p of current) {
    if (Number(p.quantity) > 0 && !targets.has(p.ticker.toUpperCase())) out.absent.push(p.ticker);
  }
  return out;
}

/** Minimal CSV reader for B3 exports (semicolon or comma separated, quoted fields, BOM). */
export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const semicolons = (firstLine.match(/;/g) ?? []).length;
  const commas = (firstLine.match(/,/g) ?? []).length;
  const delimiter = semicolons >= commas ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i]!;
    if (quoted) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch !== "\r") {
      field += ch;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}
