import { useMemo } from "react";
import { useBenchmark } from "./use-benchmark";
import { useIncomeSummary } from "./use-income";
import { usePortfolio } from "./use-portfolio";
import { dividendYield, historyLabels, periodReturn, type DashboardPeriod } from "@/lib/dashboard";

/**
 * Everything the Resumo dashboard shows, derived from the user's real data:
 * portfolio (transactions + current quotes), income (fund history) and the monthly closes
 * already fetched for the IFIX comparison. No mock series are produced here.
 */
export function useDashboardMetrics(period: DashboardPeriod) {
  const p = usePortfolio();
  const income = useIncomeSummary(p, period);
  const bench = useBenchmark(p.positions.length > 0);

  const history = useMemo(() => {
    const all = bench.data?.history ?? [];
    return historyLabels(all.slice(-period));
  }, [bench.data, period]);

  const ret = useMemo(() => periodReturn(history), [history]);
  const dy12m = dividendYield(income.income12m, p.totals.patrimony);
  const hasHistory = history.some((h) => h.marketValue != null);

  return {
    p,
    income,
    bench,
    history,
    periodReturn: ret,
    dy12m,
    hasHistory,
    historyLoading: bench.isLoading,
    historyError: bench.data?.historyError ?? null,
  };
}
