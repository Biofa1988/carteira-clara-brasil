import { useMemo } from "react";
import { monthlyFundDividends, round2 } from "@/lib/fii";
import { useDividendHistory } from "./use-dividend-history";

export interface FundIncome {
  /** Monthly total the current position would have received, inside the requested window. */
  months: { month: string; label: string; total: number }[];
  /** Sum of the requested window (12 months by default). */
  incomePeriod: number;
  /** Sum of the last 12 calendar months, regardless of the window (used by yield on cost). */
  income12m: number;
  /** Average of the 3 complete months before the current one (same rule as the registered estimate). */
  monthlyIncome: number;
  loading: boolean;
  error: string | null;
  hasData: boolean;
}

/**
 * Income series from the funds' public dividend history multiplied by the current position.
 * Used by the Resumo cards and the goal progress, so they match the "Proventos por mês" chart.
 * `months` only changes the window shown; the 12m total keeps its own meaning.
 */
export function useFundIncome(
  positions: { ticker: string; quantity: number }[],
  months = 12,
): FundIncome {
  const tickers = positions.map((p) => p.ticker);
  const history = useDividendHistory(tickers);
  const key = positions.map((p) => `${p.ticker}:${p.quantity}`).join(",");

  const series = useMemo(
    () => monthlyFundDividends(history.items, positions, months, new Date()),
    // The key covers ticker and quantity; positions itself changes identity on every portfolio render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history.items, key, months],
  );

  const series12 = useMemo(
    () => (months === 12 ? series : monthlyFundDividends(history.items, positions, 12, new Date())),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history.items, key, months, series],
  );

  return useMemo(() => {
    const incomePeriod = round2(series.reduce((s, m) => s + m.total, 0));
    const income12m = round2(series12.reduce((s, m) => s + m.total, 0));
    const complete = series12.slice(-4, -1);
    const monthlyIncome = round2(complete.reduce((s, m) => s + m.total, 0) / 3);
    return {
      months: series,
      incomePeriod,
      income12m,
      monthlyIncome,
      loading: history.loading,
      error: history.error,
      hasData: history.items.length > 0,
    };
  }, [series, series12, history.loading, history.error, history.items.length]);
}
