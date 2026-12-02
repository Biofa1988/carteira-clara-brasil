// Pure helpers for the quote pipeline: token cleanup, cache window and response parsing.
// No I/O here — see quotes.functions.ts for the providers, covered by quotes.test.ts.

import { isB3Open } from "./fii";

export type QuoteSource = "brapi" | "yahoo" | "close";

export interface Quote {
  price: number;
  changePercent: number | null;
  name: string | null;
  updatedAt: string | null;
  /** Which feed answered: brapi (token), Yahoo Finance (free) or the last close from Fundamentus. */
  source: QuoteSource;
  /** True when this is an older quote kept while the refresh failed. */
  stale?: boolean;
}

export interface QuotesResult {
  configured: boolean;
  quotes: Record<string, Quote>;
  errors: string[];
  /** Provider problem worth showing to the user (brapi refused, Yahoo down, only closes available). */
  warning: string | null;
}

/** Keys pasted in the dashboard often arrive wrapped in quotes or with spaces around them. */
export function normalizeApiToken(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const token = raw
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim();
  return token === "" ? null : token;
}

/**
 * Server cache window per ticker. Free feeds publish every 15–30 min, so asking more often only burns
 * quota: 5 minutes while B3 is open and 30 minutes outside trading hours.
 */
export function quoteCacheMs(now: Date): number {
  return isB3Open(now) ? 5 * 60_000 : 30 * 60_000;
}

interface YahooMeta {
  regularMarketPrice?: number;
  regularMarketChangePercent?: number;
  regularMarketTime?: number;
  chartPreviousClose?: number;
  previousClose?: number;
  longName?: string;
  shortName?: string;
}

/** Yahoo Finance chart payload (`/v8/finance/chart/{TICKER}.SA?range=1d`) → quote. */
export function yahooQuote(json: unknown): Quote | null {
  const meta = (json as { chart?: { result?: Array<{ meta?: YahooMeta }> } })?.chart?.result?.[0]
    ?.meta;
  if (!meta || typeof meta.regularMarketPrice !== "number" || !(meta.regularMarketPrice > 0))
    return null;
  const previous =
    typeof meta.chartPreviousClose === "number" ? meta.chartPreviousClose : meta.previousClose;
  const changePercent =
    typeof meta.regularMarketChangePercent === "number"
      ? meta.regularMarketChangePercent
      : typeof previous === "number" && previous > 0
        ? ((meta.regularMarketPrice - previous) / previous) * 100
        : null;
  return {
    price: meta.regularMarketPrice,
    changePercent,
    name: meta.longName ?? meta.shortName ?? null,
    updatedAt:
      typeof meta.regularMarketTime === "number"
        ? new Date(meta.regularMarketTime * 1000).toISOString()
        : null,
    source: "yahoo",
  };
}

interface BrapiRow {
  regularMarketPrice?: number;
  regularMarketChangePercent?: number;
  shortName?: string;
  longName?: string;
  regularMarketTime?: string;
}

/** brapi `/api/quote/{TICKER}` payload → quote. */
export function brapiQuote(json: unknown): Quote | null {
  const row = (json as { results?: BrapiRow[] })?.results?.[0];
  if (!row || typeof row.regularMarketPrice !== "number" || !(row.regularMarketPrice > 0))
    return null;
  return {
    price: row.regularMarketPrice,
    changePercent:
      typeof row.regularMarketChangePercent === "number" ? row.regularMarketChangePercent : null,
    name: row.longName ?? row.shortName ?? null,
    updatedAt: row.regularMarketTime ?? null,
    source: "brapi",
  };
}
