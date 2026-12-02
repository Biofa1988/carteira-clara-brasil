import { useMarket } from "@/hooks/use-market";
import type { usePortfolio } from "@/hooks/use-portfolio";
import type { TickerEventsMap } from "@/hooks/use-ticker-events";
import { isEventAlertTriggered, isIndicatorAlertTriggered, type AlertKind } from "@/lib/fii";
import { formatBRL, formatDate, formatDecimal, formatPctValue } from "@/lib/format";

export interface AlertRow {
  id: string;
  ticker: string;
  kind: string;
  direction: string;
  target_price: number;
  active: boolean;
  created_at?: string;
  seen_event?: string | null;
  seen_at?: string | null;
}

export const ALERT_KINDS: Record<AlertKind, { label: string; needsValue: boolean }> = {
  price: { label: "Preço alvo", needsValue: true },
  dy: { label: "DY mínimo", needsValue: true },
  pvp: { label: "P/VP máximo", needsValue: true },
  change: { label: "Oscilação do dia", needsValue: true },
  dividend: { label: "Novo provento", needsValue: false },
  fact: { label: "Novo fato relevante", needsValue: false },
};

/** Alerts that fire on a published event instead of a market threshold. */
export function isEventAlertKind(kind: string): kind is "dividend" | "fact" {
  return kind === "dividend" || kind === "fact";
}

export function describeAlert(a: AlertRow): string {
  const t = Number(a.target_price);
  switch (a.kind as AlertKind) {
    case "dy":
      return `DY ≥ ${formatPctValue(t)}`;
    case "pvp":
      return `P/VP ≤ ${formatDecimal(t)}`;
    case "change":
      return `oscilar ±${formatPctValue(t, 1)} no dia`;
    case "dividend":
      return "novo provento anunciado";
    case "fact":
      return "novo fato relevante";
    default:
      return `${a.direction === "below" ? "cair até" : "subir até"} ${formatBRL(t)}`;
  }
}

export interface AlertEvaluation {
  hit: boolean;
  current: string;
  /** Event id of the alert that fired, used by "marcar como visto". */
  eventKey: string | null;
  /** Link to the material fact, when the event is a fact. */
  eventUrl: string | null;
}

/**
 * Evaluates any alert kind against live quotes (price, daily change), market indicators (DY, P/VP)
 * or the fund's latest published event (new dividend, new material fact).
 */
export function useAlertEvaluator(
  p: ReturnType<typeof usePortfolio>,
  events: TickerEventsMap = {},
) {
  const market = useMarket();
  return (a: AlertRow): AlertEvaluation => {
    const kind = (a.kind || "price") as AlertKind;

    if (isEventAlertKind(kind)) {
      if (kind === "dividend") {
        const ev = events[a.ticker]?.dividend;
        const hit = a.active && isEventAlertTriggered(ev, a.created_at ?? "", a.seen_event);
        const current = ev
          ? `${formatBRL(ev.value)}/cota · data com ${formatDate(ev.comDate ?? ev.date)}`
          : "Nenhum provento anunciado ainda";
        return { hit, current, eventKey: ev?.key ?? null, eventUrl: null };
      }
      const ev = events[a.ticker]?.fact;
      const hit = a.active && isEventAlertTriggered(ev, a.created_at ?? "", a.seen_event);
      const current = ev ? `${ev.kind} · ${formatDate(ev.date)}` : "Nenhum fato relevante ainda";
      return { hit, current, eventKey: ev?.key ?? null, eventUrl: ev?.url ?? null };
    }

    const q = p.quotes[a.ticker];
    const pos = p.positions.find((x) => x.ticker === a.ticker);
    const m = market.byTicker.get(a.ticker);
    const price = q?.price ?? (pos && pos.priceSource === "manual" ? pos.price : null);
    const metrics = {
      price,
      dy: m?.dy ?? null,
      pvp: m?.pvp ?? null,
      changePercent: q?.changePercent ?? null,
    };
    const hit =
      a.active &&
      isIndicatorAlertTriggered(
        kind,
        a.direction as "above" | "below",
        Number(a.target_price),
        metrics,
      );
    const current =
      kind === "dy"
        ? `DY atual: ${formatPctValue(metrics.dy)}`
        : kind === "pvp"
          ? `P/VP atual: ${formatDecimal(metrics.pvp)}`
          : kind === "change"
            ? `Variação hoje: ${metrics.changePercent != null ? `${metrics.changePercent.toFixed(2)}%` : "sem cotação"}`
            : `Atual: ${price != null ? formatBRL(price) : "sem cotação"}`;
    return { hit, current, eventKey: null, eventUrl: null };
  };
}
