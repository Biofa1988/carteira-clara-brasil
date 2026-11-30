import { Link } from "@tanstack/react-router";
import { CalendarClock } from "lucide-react";
import type { usePortfolio } from "@/hooks/use-portfolio";
import { useDividendForecast } from "@/hooks/use-dividend-forecast";
import { formatBRL, formatDate, formatNumber } from "@/lib/format";

/**
 * "Proventos a receber": announced dividends with a future payment date plus a projection of the next
 * payment for funds that have not announced yet. The projection is always labelled as such.
 */
export function UpcomingDividends({ portfolio, compact = false }: { portfolio: ReturnType<typeof usePortfolio>; compact?: boolean }) {
  const txs = portfolio.transactions.map((t) => ({
    ticker: t.ticker,
    kind: t.kind as "buy" | "sell",
    quantity: Number(t.quantity),
    price: Number(t.price),
    fees: Number(t.fees),
    trade_date: t.trade_date,
  }));
  const forecast = useDividendForecast(
    portfolio.positions.map((p) => p.ticker),
    txs,
  );

  const rows = [
    ...forecast.announced.map((d) => ({ d, estimated: false })),
    ...forecast.estimated.map((d) => ({ d, estimated: true })),
  ].sort((a, b) => (a.d.payDate ?? "").localeCompare(b.d.payDate ?? ""));
  const shown = compact ? rows.slice(0, 4) : rows;

  return (
    <section className="surface p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <CalendarClock className="size-4 text-primary" /> Proventos a receber
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">Anunciados + previsão do próximo ciclo</p>
        </div>
        <div className="text-right">
          <p className="num text-2xl font-semibold text-gain">{formatBRL(forecast.total)}</p>
          {forecast.estimatedTotal > 0 && (
            <p className="text-xs text-muted-foreground">
              {formatBRL(forecast.announcedTotal)} anunciado · {formatBRL(forecast.estimatedTotal)} previsto
            </p>
          )}
        </div>
      </div>

      {forecast.loading ? (
        <div className="grid gap-2">
          <div className="h-12 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-12 animate-pulse rounded-xl bg-muted/50" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {forecast.error ?? "Nenhum provento anunciado ou previsto para os seus fundos no momento."}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {shown.map(({ d, estimated }) => (
            <li key={`${d.ticker}|${d.payDate}|${d.value}|${estimated ? "e" : "a"}`} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-semibold">
                  {d.ticker}
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      estimated ? "bg-muted text-muted-foreground" : "bg-primary/15 text-primary"
                    }`}
                  >
                    {estimated ? "previsão" : "anunciado"}
                  </span>
                </p>
                <p className="num text-xs text-muted-foreground">
                  paga em {formatDate(d.payDate ?? "")} · {formatBRL(d.value)}/cota × {formatNumber(d.quantity)}
                </p>
              </div>
              <p className="num shrink-0 text-sm font-medium">{formatBRL(d.amount)}</p>
            </li>
          ))}
        </ul>
      )}

      {compact && rows.length > 0 && (
        <Link to="/proventos" className="mt-3 inline-block text-sm text-primary hover:underline">
          Ver todos os proventos
        </Link>
      )}

      {!compact && rows.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          Anunciados vêm das fontes públicas do fundo. Quando o próximo rendimento ainda não foi divulgado, mostramos uma previsão
          baseada no último valor pago e no intervalo entre pagamentos — o valor final pode mudar.
        </p>
      )}
    </section>
  );
}
