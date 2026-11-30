import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getRecentDividends } from "@/lib/market.functions";
import { estimatedUpcomingDividends, round2, upcomingDividends, upcomingTotal, type TxInput, type UpcomingDividend } from "@/lib/fii";
import { todayISO } from "@/lib/format";

export interface DividendForecast {
  /** Dividends already announced (public source) with a payment date in the future. */
  announced: UpcomingDividend[];
  /** Next payment projected from each fund's history when nothing was announced yet. */
  estimated: UpcomingDividend[];
  announcedTotal: number;
  estimatedTotal: number;
  total: number;
  loading: boolean;
  error: string | null;
}

/** Proventos a receber: announced dividends plus a projection for funds without an announcement. */
export function useDividendForecast(tickers: string[], txs: TxInput[]): DividendForecast {
  const fetchDividends = useServerFn(getRecentDividends);
  const key = [...tickers].sort().join(",");
  const q = useQuery({
    queryKey: ["recent-dividends", key],
    queryFn: () => fetchDividends({ data: { tickers } }),
    enabled: tickers.length > 0,
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const today = todayISO();

  return useMemo(() => {
    const rows = q.data?.items ?? [];
    const announced = upcomingDividends(rows, txs, today);
    const estimated = estimatedUpcomingDividends(rows, txs, today, announced);
    const announcedTotal = upcomingTotal(announced);
    const estimatedTotal = upcomingTotal(estimated);
    return {
      announced,
      estimated,
      announcedTotal,
      estimatedTotal,
      total: round2(announcedTotal + estimatedTotal),
      loading: q.isLoading,
      error: q.data?.error ?? null,
    };
  }, [q.data, q.isLoading, txs, today]);
}
