import { useMemo } from "react";
import { monthlyDividends } from "@/lib/fii";
import { useFundIncome } from "./use-fund-income";
import type { usePortfolio } from "./use-portfolio";

export interface IncomeSummary {
  /** Average of the last 3 complete months. */
  monthlyIncome: number;
  /** Sum of the last 12 calendar months. */
  income12m: number;
  months: { month: string; label: string; total: number }[];
  yieldOnCost: number;
  loading: boolean;
  error: string | null;
  hasData: boolean;
  /** "fund" = proventos pagos pelos fundos; "registered" = proventos lançados pelo usuário. */
  source: "fund" | "registered";
}

/**
 * Single source of income for Resumo, Metas, Proventos and the assistant: the funds' public payment
 * history applied to the current position. Falls back to the dividends the user registered when no
 * public history is available (for example right after creating an account), so pages never disagree
 * with each other.
 */
export function useIncomeSummary(p: ReturnType<typeof usePortfolio>): IncomeSummary {
  const fund = useFundIncome(p.positions);
  const fallbackMonths = useMemo(
    () => monthlyDividends(p.divInputs, 12, new Date()),
    [p.divInputs],
  );
  const fromFund = fund.hasData;
  const income12m = fromFund ? fund.income12m : p.totals.income12m;

  return {
    monthlyIncome: fromFund ? fund.monthlyIncome : p.totals.monthlyIncome,
    income12m,
    months: fromFund ? fund.months : fallbackMonths,
    yieldOnCost: p.totals.invested > 0 ? income12m / p.totals.invested : 0,
    loading: fund.loading,
    error: fund.error,
    hasData: fromFund || p.divInputs.length > 0,
    source: fromFund ? "fund" : "registered",
  };
}
