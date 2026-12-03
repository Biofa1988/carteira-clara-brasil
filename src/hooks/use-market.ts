import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMarket } from "@/lib/market.functions";
import {
  evaluateRadarScore,
  isRadarEligible,
  type RadarScoreResult,
  type ScoreLabel,
} from "@/lib/fii";
import { useScoreWeights } from "@/hooks/use-score-weights";
import type { MarketRow } from "@/lib/fundamentus";

export interface ScoredRow extends MarketRow {
  score: number;
  label: ScoreLabel;
  eligible: boolean;
  breakdown: RadarScoreResult;
}

/** All FIIs with indicators + TrackFii score; cached for 10 minutes in the browser. */
export function useMarket() {
  const fetchMarket = useServerFn(getMarket);
  const weights = useScoreWeights();
  const q = useQuery({
    queryKey: ["market"],
    queryFn: () => fetchMarket(),
    staleTime: 10 * 60 * 1000,
    refetchInterval: 15 * 60 * 1000,
  });
  const rows = useMemo<ScoredRow[]>(
    () =>
      (q.data?.rows ?? []).map((r) => {
        const breakdown = evaluateRadarScore(r, weights);
        return {
          ...r,
          score: breakdown.score,
          label: breakdown.label,
          eligible: isRadarEligible(r),
          breakdown,
        };
      }),
    [q.data, weights],
  );
  const byTicker = useMemo(() => new Map(rows.map((r) => [r.ticker, r])), [rows]);
  return {
    ...q,
    rows,
    byTicker,
    updatedAt: q.data?.updatedAt ?? null,
    stale: q.data?.stale ?? false,
  };
}
