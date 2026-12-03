import { useMemo } from "react";
import { monthlyDividends, round2 } from "@/lib/fii";
import { useFundIncome } from "./use-fund-income";
import type { usePortfolio } from "./use-portfolio";

export interface IncomeSummary {
  /** Average of the last 3 complete months. */
  monthlyIncome: number;
  /** Sum of the last 12 calendar months. */
  income12m: number;
  /** Sum of the requested window (12 months by default). */
  incomePeriod: number;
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
 * with each other. `months` only changes the window shown; the 12m totals keep their meaning.
 */
export function useIncomeSummary(p: ReturnType<typeof usePortfolio>, months = 12): IncomeSummary {
  const fund = useFundIncome(p.positions, months);
  const fallbackMonths = useMemo(
    () => monthlyDividends(p.divInputs, months, new Date()),
    [p.divInputs, months],
  );
  const fromFund = fund.hasData;
  const income12m = fromFund ? fund.income12m : p.totals.income12m;
  const incomePeriod = fromFund
    ? fund.incomePeriod
    : round2(fallbackMonths.reduce((s, m) => s + m.total, 0));

  return {
    monthlyIncome: fromFund ? fund.monthlyIncome : p.totals.monthlyIncome,
    income12m,
    incomePeriod,
    months: fromFund ? fund.months : fallbackMonths,
    yieldOnCost: p.totals.invested > 0 ? income12m / p.totals.invested : 0,
    loading: fund.loading,
    error: fund.error,
    hasData: fromFund || p.divInputs.length > 0,
    source: fromFund ? "fund" : "registered",
  };
}
