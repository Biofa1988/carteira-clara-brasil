import { useMemo } from "react";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { QuotesResult } from "@/lib/quotes.functions";
import { useServerFn } from "@tanstack/react-start";
import { getQuotes } from "@/lib/quotes.functions";
import { alertsQuery, assetsQuery, dividendsQuery, settingsQuery, transactionsQuery } from "@/lib/queries";
import {
  computePositions,
  dividendsLast12m,
  isB3Open,
  normalizeSegment,
  normalizeTicker,
  projectedMonthlyIncome,
  quoteRefreshMs,
  round2,
  totalReturn,
  type TxKind,
} from "@/lib/fii";

export type PriceSource = "live" | "delayed" | "manual" | "cost";

export interface EnrichedPosition {
  ticker: string;
  segment: string;
  name: string | null;
  quantity: number;
  avgPrice: number;
  invested: number;
  price: number;
  priceSource: PriceSource;
  changePercent: number | null;
  marketValue: number;
  gain: number;
  gainPct: number;
  dividends12m: number;
  dividendsTotal: number;
  totalGain: number;
  totalGainPct: number;
  manualPrice: number | null;
}

export function useQuotes(tickers: string[]) {
  const fetchQuotes = useServerFn(getQuotes);
  const qc = useQueryClient();
  const key = [...tickers].sort().join(",");
  return useQuery({
    queryKey: ["quotes", key],
    queryFn: async () => {
      const fresh = await fetchQuotes({ data: { tickers } });
      // Keep the last known price for a ticker whose refresh failed, so it doesn't flip back to manual/average price,
      // but mark it stale so the badge stops saying the price is current.
      const prev = qc.getQueryData<QuotesResult>(["quotes", key]);
      const quotes: QuotesResult["quotes"] = { ...(prev?.quotes ?? {}) };
      for (const [ticker, quote] of Object.entries(fresh.quotes)) quotes[ticker] = quote;
      const failed = new Set(fresh.errors.map((e) => e.split(":")[0] ?? ""));
      for (const [ticker, quote] of Object.entries(prev?.quotes ?? {})) {
        if (failed.has(ticker) && !fresh.quotes[ticker]) quotes[ticker] = { ...quote, stale: true };
      }
      return { ...fresh, quotes };
    },
    enabled: tickers.length > 0,
    staleTime: 30 * 1000,
    refetchInterval: () => quoteRefreshMs(new Date()),
    refetchOnWindowFocus: true,
  });
}

export function usePortfolio() {
  const { data: txs } = useSuspenseQuery(transactionsQuery);
  const { data: assets } = useSuspenseQuery(assetsQuery);
  const { data: divs } = useSuspenseQuery(dividendsQuery);
  const { data: settings } = useSuspenseQuery(settingsQuery);

  const basePositions = useMemo(
    () =>
      computePositions(
        txs.map((t) => ({
          ticker: t.ticker,
          kind: t.kind as TxKind,
          quantity: Number(t.quantity),
          price: Number(t.price),
          fees: Number(t.fees),
          trade_date: t.trade_date,
        })),
      ).filter((p) => p.quantity > 0),
    [txs],
  );

  // Alert tickers are quoted too, so alerts work for funds not yet in the portfolio.
  const { data: alerts } = useQuery(alertsQuery);
  const tickers = useMemo(
    () =>
      Array.from(
        new Set([
          ...basePositions.map((p) => p.ticker),
          ...(alerts ?? []).filter((a) => a.active).map((a) => a.ticker),
        ]),
      ),
    [basePositions, alerts],
  );
  const quotesQuery = useQuotes(tickers);
  const quotes = quotesQuery.data?.quotes ?? {};
  /** Newest timestamp published by the feed (not the moment we asked), so the header does not overstate freshness. */
  const quotesUpdatedAt = useMemo(() => {
    const times = Object.values(quotes)
      .map((q) => (q.updatedAt ? Date.parse(q.updatedAt) : 0))
      .filter((t) => t > 0);
    return times.length > 0 ? Math.max(...times) : quotesQuery.dataUpdatedAt;
  }, [quotes, quotesQuery.dataUpdatedAt]);

  const today = new Date();
  const divInputs = useMemo(
    () => divs.map((d) => ({ ticker: d.ticker, amount: Number(d.amount), pay_date: d.pay_date })),
    [divs],
  );

  const positions: EnrichedPosition[] = basePositions
    .map((p) => {
      const asset = assets.find((a) => a.ticker === p.ticker);
      const q = quotes[p.ticker];
      const manual = asset?.manual_price != null ? Number(asset.manual_price) : null;
      const priceSource: PriceSource = q
        ? q.source === "close" || q.stale
          ? "delayed"
          : "live"
        : manual != null
          ? "manual"
          : "cost";
      const price = q ? q.price : manual != null ? manual : p.avgPrice;
      const marketValue = price * p.quantity;
      const gain = marketValue - p.invested;
      const tickerDivs = divInputs.filter((d) => normalizeTicker(d.ticker) === p.ticker);
      const dividendsTotal = round2(tickerDivs.reduce((s, d) => s + d.amount, 0));
      const total = totalReturn(marketValue, dividendsTotal, p.invested);
      return {
        ticker: p.ticker,
        segment: normalizeSegment(asset?.segment),
        name: q?.name ?? null,
        quantity: p.quantity,
        avgPrice: p.avgPrice,
        invested: p.invested,
        price,
        priceSource,
        changePercent: q?.changePercent ?? null,
        marketValue,
        gain,
        gainPct: p.invested > 0 ? gain / p.invested : 0,
        dividends12m: dividendsLast12m(tickerDivs, today),
        dividendsTotal,
        totalGain: total.gain,
        totalGainPct: total.pct,
        manualPrice: manual,
      };
    })
    .sort((a, b) => b.marketValue - a.marketValue);

  const patrimony = positions.reduce((s, p) => s + p.marketValue, 0);
  const invested = positions.reduce((s, p) => s + p.invested, 0);
  const income12m = dividendsLast12m(divInputs, today);
  const monthlyIncome = projectedMonthlyIncome(divInputs, today);
  const dividendsReceived = round2(positions.reduce((s, p) => s + p.dividendsTotal, 0));
  const total = totalReturn(patrimony, dividendsReceived, invested);

  return {
    positions,
    transactions: txs,
    assets,
    dividends: divs,
    divInputs,
    goal: settings ? Number(settings.monthly_income_goal) : 1000,
    quotes,
    quotesState: {
      loading: quotesQuery.isFetching,
      marketOpen: isB3Open(new Date()),
      configured: quotesQuery.data?.configured ?? null,
      warning: quotesQuery.data?.warning ?? null,
      errors: quotesQuery.data?.errors ?? [],
      updatedAt: quotesUpdatedAt,
      refetch: quotesQuery.refetch,
    },
    totals: {
      patrimony,
      invested,
      gain: patrimony - invested,
      gainPct: invested > 0 ? (patrimony - invested) / invested : 0,
      income12m,
      monthlyIncome,
      yieldOnCost: invested > 0 ? income12m / invested : 0,
      dividendsReceived,
      totalGain: total.gain,
      totalGainPct: total.pct,
    },
  };
}
