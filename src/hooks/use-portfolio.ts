import { useMemo } from "react";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getQuotes } from "@/lib/quotes.functions";
import { assetsQuery, dividendsQuery, settingsQuery, transactionsQuery } from "@/lib/queries";
import {
  computePositions,
  dividendsLast12m,
  projectedMonthlyIncome,
  type TxKind,
} from "@/lib/fii";

export type PriceSource = "live" | "manual" | "cost";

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
  manualPrice: number | null;
}

export function useQuotes(tickers: string[]) {
  const fetchQuotes = useServerFn(getQuotes);
  const key = [...tickers].sort().join(",");
  return useQuery({
    queryKey: ["quotes", key],
    queryFn: () => fetchQuotes({ data: { tickers } }),
    enabled: tickers.length > 0,
    staleTime: 5 * 60 * 1000,
    refetchInterval: 5 * 60 * 1000,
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

  const tickers = useMemo(() => basePositions.map((p) => p.ticker), [basePositions]);
  const quotesQuery = useQuotes(tickers);
  const quotes = quotesQuery.data?.quotes ?? {};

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
      const priceSource: PriceSource = q ? "live" : manual != null ? "manual" : "cost";
      const price = q ? q.price : manual != null ? manual : p.avgPrice;
      const marketValue = price * p.quantity;
      const gain = marketValue - p.invested;
      return {
        ticker: p.ticker,
        segment: asset?.segment ?? "Outros",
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
        dividends12m: dividendsLast12m(
          divInputs.filter((d) => d.ticker === p.ticker),
          today,
        ),
        manualPrice: manual,
      };
    })
    .sort((a, b) => b.marketValue - a.marketValue);

  const patrimony = positions.reduce((s, p) => s + p.marketValue, 0);
  const invested = positions.reduce((s, p) => s + p.invested, 0);
  const income12m = dividendsLast12m(divInputs, today);
  const monthlyIncome = projectedMonthlyIncome(divInputs, today);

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
      configured: quotesQuery.data?.configured ?? null,
      errors: quotesQuery.data?.errors ?? [],
      updatedAt: quotesQuery.dataUpdatedAt,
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
    },
  };
}
