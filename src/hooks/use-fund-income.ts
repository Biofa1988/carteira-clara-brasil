import { useMemo } from "react";
import { monthlyFundDividends, round2 } from "@/lib/fii";
import { useDividendHistory } from "./use-dividend-history";

export interface FundIncome {
  /** Monthly total the current position would have received, last 12 calendar months. */
  months: { month: string; label: string; total: number }[];
  /** Sum of the last 12 months. */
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
 */
export function useFundIncome(positions: { ticker: string; quantity: number }[]): FundIncome {
  const tickers = positions.map((p) => p.ticker);
  const history = useDividendHistory(tickers);
  const key = positions.map((p) => `${p.ticker}:${p.quantity}`).join(",");

  const months = useMemo(
    () => monthlyFundDividends(history.items, positions, 12, new Date()),
    // The key covers ticker and quantity; positions itself changes identity on every portfolio render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [history.items, key],
  );

  return useMemo(() => {
    const income12m = round2(months.reduce((s, m) => s + m.total, 0));
    const complete = months.slice(-4, -1);
    const monthlyIncome = round2(complete.reduce((s, m) => s + m.total, 0) / 3);
    return {
      months,
      income12m,
      monthlyIncome,
      loading: history.loading,
      error: history.error,
      hasData: history.items.length > 0,
    };
  }, [months, history.loading, history.error, history.items.length]);
}
