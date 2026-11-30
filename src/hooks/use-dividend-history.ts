import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getRecentDividends } from "@/lib/market.functions";
import type { FundDividendInput } from "@/lib/fii";

export interface DividendHistory {
  items: FundDividendInput[];
  loading: boolean;
  error: string | null;
}

/**
 * Public dividend history (paid and announced) for the given funds, shared with the "proventos a
 * receber" query so both use the same 30 minute browser cache.
 */
export function useDividendHistory(tickers: string[]): DividendHistory {
  const fetchDividends = useServerFn(getRecentDividends);
  const key = [...tickers].sort().join(",");
  const q = useQuery({
    queryKey: ["recent-dividends", key],
    queryFn: () => fetchDividends({ data: { tickers } }),
    enabled: tickers.length > 0,
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const items = useMemo<FundDividendInput[]>(
    () => (q.data?.items ?? []).map((d) => ({ ticker: d.ticker, payDate: d.payDate, value: Number(d.value) })),
    [q.data],
  );

  return { items, loading: q.isLoading, error: q.data?.error ?? null };
}
