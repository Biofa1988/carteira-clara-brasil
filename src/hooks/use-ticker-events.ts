import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getTickerEvents, type TickerEvents } from "@/lib/market.functions";

export type TickerEventsMap = Record<string, TickerEvents>;

/**
 * Latest announced dividend and latest material fact per fund, shared by the alerts screen and the
 * Resumo. Cached for 30 minutes, the same window used by the public payment history.
 */
export function useTickerEvents(tickers: string[]): TickerEventsMap {
  const fetchEvents = useServerFn(getTickerEvents);
  const list = [...new Set(tickers)].sort();
  const key = list.join(",");
  const q = useQuery({
    queryKey: ["ticker-events", key],
    queryFn: () => fetchEvents({ data: { tickers: list } }),
    enabled: list.length > 0,
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  return q.data ?? {};
}

/**
 * Events for the active "novo provento" / "novo fato relevante" alerts only, so a portfolio without
 * event alerts does not fetch the Fundamentus pages.
 */
export function useAlertEvents(
  alerts: { ticker: string; kind: string; active: boolean }[],
): TickerEventsMap {
  const tickers = alerts
    .filter((a) => a.active && (a.kind === "dividend" || a.kind === "fact"))
    .map((a) => a.ticker);
  return useTickerEvents(tickers);
}
