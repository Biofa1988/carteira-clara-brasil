// Pure helpers that build the TrackFii AI analysis context. No I/O, covered by
// src/lib/assistant-context.test.ts, so the numbers the assistant sees are testable.

import { round2 } from "./fii";

export interface MarketFactFlags {
  dy_12m: number | null;
  pvp: number | null;
  vacancia: number | null;
  liquidez_diaria: number | null;
  ffo_yield: number | null;
}

/** Percentage of `part` over `total`, rounded; 0 when `total` is not positive. */
export function pct(part: number, total: number): number {
  return total > 0 ? round2((part / total) * 100) : 0;
}

/**
 * Snapshot flags worth mentioning about a fund. These describe the data currently available, not a
 * trend: the assistant is instructed not to claim a time trend without a historical series.
 */
export function variationFlags(f: MarketFactFlags): string[] {
  const flags: string[] = [];
  if (f.dy_12m != null && f.dy_12m > 15)
    flags.push("DY 12m acima de 15% (verificar sustentabilidade/efeito não recorrente)");
  if (f.dy_12m != null && f.dy_12m > 0 && f.ffo_yield != null && f.ffo_yield / f.dy_12m < 1)
    flags.push("Cobertura FFO/DY abaixo de 1,00");
  if (f.pvp != null && f.pvp > 1.15) flags.push("P/VP acima de 1,15 (prêmio patrimonial)");
  if (f.pvp != null && f.pvp < 0.8) flags.push("P/VP abaixo de 0,80 (desconto; avaliar motivo)");
  if (f.vacancia != null && f.vacancia > 10) flags.push("Vacância acima de 10%");
  if (f.liquidez_diaria != null && f.liquidez_diaria < 200_000)
    flags.push("Liquidez diária abaixo de R$ 200 mil");
  return flags;
}

/**
 * Last 6 months with the change against the previous month. The first month has no previous value,
 * so its deltas are null instead of an invented comparison.
 */
export function monthlyChange(months: { month: string; total: number }[]) {
  const recent = months.slice(-6);
  return recent.map((m, i) => {
    const prev = i > 0 ? recent[i - 1]!.total : null;
    const delta = prev != null ? round2(m.total - prev) : null;
    const deltaPct = prev != null && prev > 0 ? round2(((m.total - prev) / prev) * 100) : null;
    return { ...m, variacao_vs_mes_anterior: delta, variacao_pct_vs_mes_anterior: deltaPct };
  });
}

export interface SegmentAllocation {
  segmento: string;
  valor: number;
  investido: number;
  ativos: number;
}

export interface SegmentConcentration extends SegmentAllocation {
  pct_valor: number;
  pct_investido: number;
}

/** Concentration by segment, biggest first. Funds without a segment fall under "Não classificado". */
export function concentrationBySegment(
  items: { segmento: string | null; valor: number; investido: number }[],
): SegmentConcentration[] {
  const totalValue = items.reduce((s, i) => s + i.valor, 0);
  const totalInvested = items.reduce((s, i) => s + i.investido, 0);
  const grouped = items.reduce<Record<string, SegmentAllocation>>((acc, item) => {
    const segment = item.segmento || "Não classificado";
    const entry = (acc[segment] ??= { segmento: segment, valor: 0, investido: 0, ativos: 0 });
    entry.valor += item.valor;
    entry.investido += item.investido;
    entry.ativos += 1;
    return acc;
  }, {});
  return Object.values(grouped)
    .map((s) => ({
      ...s,
      valor: round2(s.valor),
      investido: round2(s.investido),
      pct_valor: pct(s.valor, totalValue),
      pct_investido: pct(s.investido, totalInvested),
    }))
    .sort((a, b) => b.valor - a.valor);
}
