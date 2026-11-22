import { useMarket } from "@/hooks/use-market";
import type { usePortfolio } from "@/hooks/use-portfolio";
import { isIndicatorAlertTriggered, type AlertKind } from "@/lib/fii";
import { formatBRL, formatDecimal, formatPctValue } from "@/lib/format";

export interface AlertRow {
  id: string;
  ticker: string;
  kind: string;
  direction: string;
  target_price: number;
  active: boolean;
}

export const ALERT_KINDS: Record<Exclude<AlertKind, "dividend" | "fact">, { label: string; unit: string }> = {
  price: { label: "Preço alvo", unit: "R$" },
  dy: { label: "DY mínimo", unit: "%" },
  pvp: { label: "P/VP máximo", unit: "" },
  change: { label: "Oscilação do dia", unit: "%" },
};

export function describeAlert(a: AlertRow): string {
  const t = Number(a.target_price);
  switch (a.kind as AlertKind) {
    case "dy":
      return `DY ≥ ${formatPctValue(t)}`;
    case "pvp":
      return `P/VP ≤ ${formatDecimal(t)}`;
    case "change":
      return `oscilar ±${formatPctValue(t, 1)} no dia`;
    default:
      return `${a.direction === "below" ? "cair até" : "subir até"} ${formatBRL(t)}`;
  }
}

/** Evaluates any alert kind against live quotes (price, daily change) and market indicators (DY, P/VP). */
export function useAlertEvaluator(p: ReturnType<typeof usePortfolio>) {
  const market = useMarket();
  return (a: AlertRow) => {
    const kind = (a.kind || "price") as AlertKind;
    const q = p.quotes[a.ticker];
    const pos = p.positions.find((x) => x.ticker === a.ticker);
    const m = market.byTicker.get(a.ticker);
    const price = q?.price ?? (pos && pos.priceSource === "manual" ? pos.price : null);
    const metrics = { price, dy: m?.dy ?? null, pvp: m?.pvp ?? null, changePercent: q?.changePercent ?? null };
    const hit = a.active && isIndicatorAlertTriggered(kind, a.direction as "above" | "below", Number(a.target_price), metrics);
    const current =
      kind === "dy"
        ? `DY atual: ${formatPctValue(metrics.dy)}`
        : kind === "pvp"
          ? `P/VP atual: ${formatDecimal(metrics.pvp)}`
          : kind === "change"
            ? `Variação hoje: ${metrics.changePercent != null ? `${metrics.changePercent.toFixed(2)}%` : "sem cotação"}`
            : `Atual: ${price != null ? formatBRL(price) : "sem cotação"}`;
    return { hit, current };
  };
}
