// Pure dashboard math: period windows, invested cost over time and the portfolio value series.
// No I/O — the monthly closes come from the benchmark server function, covered by
// src/lib/dashboard.test.ts.

import {
  computePositions,
  monthLabel,
  normalizeTicker,
  quantityHeldAt,
  round2,
  type TxInput,
} from "./fii";

/** Period windows offered by the dashboard filter (months, including the current one). */
export type DashboardPeriod = 3 | 6 | 12;

export const DASHBOARD_PERIODS: DashboardPeriod[] = [3, 6, 12];

export function periodLabel(period: DashboardPeriod): string {
  return period === 12 ? "12 meses" : `${period} meses`;
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Month keys ("YYYY-MM") of the last `period` months, oldest first, ending at `today`'s month. */
export function periodMonths(period: number, today: Date): string[] {
  const out: string[] = [];
  for (let i = period - 1; i >= 0; i--) {
    out.push(monthKey(new Date(today.getFullYear(), today.getMonth() - i, 1)));
  }
  return out;
}

/** Last day of a "YYYY-MM" month as "YYYY-MM-DD" (no timezone surprises: UTC arithmetic). */
export function monthEnd(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y ?? 1970, m ?? 1, 0)).getUTCDate();
  return `${month}-${String(last).padStart(2, "0")}`;
}

/** Cost basis of the positions held at the end of `month`, from the user's own transactions. */
export function investedAt(txs: TxInput[], month: string): number {
  const end = monthEnd(month);
  const upto = txs.filter((t) => String(t.trade_date).slice(0, 10) <= end);
  return round2(computePositions(upto).reduce((s, p) => s + p.invested, 0));
}

export interface PortfolioHistoryPoint {
  month: string;
  /** Market value of the positions with a real close that month; null when no fund was covered. */
  marketValue: number | null;
  /** Cost basis of the positions at the end of the month (always available from transactions). */
  invested: number;
  /** Funds with a real close that month. */
  covered: number;
  /** Funds held that month. */
  total: number;
}

/**
 * Monthly portfolio value using the closes the server actually fetched. A fund without a close in a
 * given month is skipped (and counted in `covered`/`total`), never interpolated or zero-filled.
 */
export function portfolioHistory(
  months: string[],
  txs: TxInput[],
  closes: Record<string, Record<string, number>>,
): PortfolioHistoryPoint[] {
  const tickers = Array.from(new Set(txs.map((t) => normalizeTicker(t.ticker))));
  return months.map((month) => {
    const end = monthEnd(month);
    let marketValue = 0;
    let covered = 0;
    let total = 0;
    for (const ticker of tickers) {
      const quantity = quantityHeldAt(txs, ticker, end);
      if (quantity <= 0) continue;
      total += 1;
      const close = closes[ticker]?.[month];
      if (close == null || !(Number(close) > 0)) continue;
      marketValue += quantity * Number(close);
      covered += 1;
    }
    return {
      month,
      marketValue: covered > 0 ? round2(marketValue) : null,
      invested: investedAt(txs, month),
      covered,
      total,
    };
  });
}

export interface PeriodReturn {
  from: string | null;
  to: string | null;
  start: number | null;
  end: number | null;
  change: number | null;
  pct: number | null;
}

/** Market-value change between the first and last months that have a real close. */
export function periodReturn(history: PortfolioHistoryPoint[]): PeriodReturn {
  const valid = history.filter((p) => p.marketValue != null);
  if (valid.length < 2) {
    return { from: null, to: null, start: null, end: null, change: null, pct: null };
  }
  const first = valid[0]!;
  const last = valid[valid.length - 1]!;
  const start = first.marketValue as number;
  const end = last.marketValue as number;
  const change = round2(end - start);
  return {
    from: first.month,
    to: last.month,
    start,
    end,
    change,
    pct: start > 0 ? change / start : null,
  };
}

/** Current dividend yield: the last 12 months of income over the current market value. */
export function dividendYield(income12m: number, marketValue: number): number {
  return marketValue > 0 && Number.isFinite(income12m) ? income12m / marketValue : 0;
}

/** "jan/26" labels for chart axes, reusing the portfolio month label. */
export function historyLabels(history: PortfolioHistoryPoint[]) {
  return history.map((p) => ({ ...p, label: monthLabel(p.month) }));
}
