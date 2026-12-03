import { parseBRNumber } from "./fundamentus";

/** Month key "YYYY-MM" → closing value of that month. */
export type MonthSeries = Map<string, number>;

const BRT_OFFSET_MS = 3 * 60 * 60 * 1000;

/** "YYYY-MM" of a date in São Paulo time (UTC−3). */
export function brtMonthKey(d: Date): string {
  return new Date(d.getTime() - BRT_OFFSET_MS).toISOString().slice(0, 7);
}

/** The last `count` month keys ending at the current month, oldest first. */
export function lastMonths(now: Date, count = 13): string[] {
  const [y, m] = brtMonthKey(now).split("-").map(Number) as [number, number];
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push(d.toISOString().slice(0, 7));
  }
  return out;
}

interface YahooChart {
  chart?: {
    result?: {
      meta?: { gmtoffset?: number };
      timestamp?: number[];
      indicators?: {
        quote?: { close?: (number | null)[] }[];
        adjclose?: { adjclose?: (number | null)[] }[];
      };
    }[];
  };
}

export interface YahooMonthlySeries {
  /** Raw monthly closes (real market price). */
  close: MonthSeries;
  /** Dividend-adjusted closes (total return) when Yahoo sends them. */
  adjusted: MonthSeries;
}

function monthSeriesFrom(
  values: (number | null)[] | undefined,
  timestamps: number[],
  offset: number,
): MonthSeries {
  const out: MonthSeries = new Map();
  timestamps.forEach((t, i) => {
    const v = values?.[i];
    if (v == null || !Number.isFinite(v) || v <= 0) return;
    out.set(new Date(t * 1000 + offset).toISOString().slice(0, 7), v);
  });
  return out;
}

/**
 * Both series from one Yahoo chart response: `close` for the real portfolio value and `adjusted` for
 * total-return comparisons. Fetch once, parse once.
 */
export function parseYahooMonthlySeries(json: unknown): YahooMonthlySeries {
  const r = (json as YahooChart)?.chart?.result?.[0];
  if (!r?.timestamp) return { close: new Map(), adjusted: new Map() };
  const offset = (r.meta?.gmtoffset ?? -10800) * 1000;
  return {
    close: monthSeriesFrom(r.indicators?.quote?.[0]?.close, r.timestamp, offset),
    adjusted: monthSeriesFrom(r.indicators?.adjclose?.[0]?.adjclose, r.timestamp, offset),
  };
}

/** Monthly closes from a Yahoo chart response. Uses dividend-adjusted closes (total return) when present; the last point of a month wins. */
export function parseYahooMonthly(json: unknown): MonthSeries {
  const { close, adjusted } = parseYahooMonthlySeries(json);
  return adjusted.size > 0 ? adjusted : close;
}

interface B3IndexYear {
  results?: ({ day: number } & Record<string, string | number | null>)[];
}

/** Month closes for one year of a B3 index ("GetPortfolioDay": rows are days 1–31, columns rateValue1..12 are months). */
export function parseB3IndexYear(json: unknown, year: number): MonthSeries {
  const rows = [...((json as B3IndexYear)?.results ?? [])].sort((a, b) => a.day - b.day);
  const out: MonthSeries = new Map();
  for (let m = 1; m <= 12; m++) {
    let last: number | null = null;
    for (const row of rows) {
      const raw = row[`rateValue${m}`];
      const v = typeof raw === "string" ? parseBRNumber(raw) : null;
      if (v != null && v > 0) last = v;
    }
    if (last != null) out.set(`${year}-${String(m).padStart(2, "0")}`, last);
  }
  return out;
}

export interface BenchmarkPoint {
  month: string; // YYYY-MM
  portfolio: number | null; // fraction since the first month, e.g. 0.05 = +5%
  ifix: number | null;
}

export interface BenchmarkComparison {
  points: BenchmarkPoint[];
  included: string[];
  excluded: string[];
}

/**
 * Compares the current holdings (fixed quantities, total return) against the IFIX over the given months.
 * A fund enters only if it has a close for every month, so the curve isn't distorted by late listings.
 */
export function buildComparison(
  months: string[],
  holdings: { ticker: string; quantity: number }[],
  prices: Record<string, MonthSeries>,
  ifix: MonthSeries,
): BenchmarkComparison {
  const included: string[] = [];
  const excluded: string[] = [];
  for (const h of holdings) {
    const s = prices[h.ticker];
    if (h.quantity > 0 && s && months.every((m) => s.has(m))) included.push(h.ticker);
    else excluded.push(h.ticker);
  }
  const qty = new Map(holdings.map((h) => [h.ticker, h.quantity]));
  const valueAt = (m: string) =>
    included.reduce((sum, t) => sum + (qty.get(t) ?? 0) * (prices[t]?.get(m) ?? 0), 0);
  const first = months[0];
  const base = first && included.length ? valueAt(first) : 0;
  const ifixBase = first ? ifix.get(first) : undefined;
  const points = months.map((m) => {
    const i = ifix.get(m);
    return {
      month: m,
      portfolio: base > 0 ? valueAt(m) / base - 1 : null,
      ifix: ifixBase && i != null ? i / ifixBase - 1 : null,
    };
  });
  return { points, included, excluded };
}

const MONTHS_PT = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
/** "2026-11" → "nov/26". */
export function monthLabel(key: string): string {
  const [y, m] = key.split("-");
  return `${MONTHS_PT[Number(m) - 1] ?? m}/${(y ?? "").slice(2)}`;
}
