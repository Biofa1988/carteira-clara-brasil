import { useMemo } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useMarket, type ScoredRow } from "@/hooks/use-market";
import { formatBRL, formatCompactBRL, formatDecimal, formatPctValue } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/app/ui";
import { MarketSourceNote, ScoreBadge, SkeletonRows, TickerLink } from "@/components/app/market";

const SORTS = {
  dy: { label: "Maiores DY", pick: (r: ScoredRow) => r.dy, dir: -1 },
  pvp: { label: "Menor P/VP", pick: (r: ScoredRow) => (r.pvp && r.pvp > 0 ? r.pvp : null), dir: 1 },
  liquidez: { label: "Maior liquidez", pick: (r: ScoredRow) => r.liquidity, dir: -1 },
  vacancia: { label: "Menor vacância", pick: (r: ScoredRow) => ((r.properties ?? 0) > 0 ? r.vacancy : null), dir: 1 },
  valor: { label: "Maiores fundos", pick: (r: ScoredRow) => r.marketValue, dir: -1 },
  score: { label: "Score TrackFii", pick: (r: ScoredRow) => r.score, dir: -1 },
} as const;
type SortKey = keyof typeof SORTS;
const PAGE = 20;

export const Route = createFileRoute("/_authenticated/mercado")({
  validateSearch: (s: Record<string, unknown>): { ordem?: SortKey | undefined; q?: string | undefined; pagina?: number | undefined } => ({
    ordem: typeof s["ordem"] === "string" && s["ordem"] in SORTS ? (s["ordem"] as SortKey) : undefined,
    q: typeof s["q"] === "string" && s["q"] ? s["q"].slice(0, 20) : undefined,
    pagina: Number(s["pagina"]) > 1 ? Math.floor(Number(s["pagina"])) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Ranking de FIIs — TrackFii" },
      { name: "description", content: "Ranking de fundos imobiliários por dividend yield, P/VP, liquidez e vacância." },
      { property: "og:title", content: "Ranking de FIIs — TrackFii" },
      { property: "og:description", content: "Ranking de fundos imobiliários por dividend yield, P/VP, liquidez e vacância." },
    ],
  }),
  component: Mercado,
});

function Mercado() {
  const { ordem = "dy", q = "", pagina = 1 } = Route.useSearch();
  const navigate = useNavigate({ from: "/mercado" });
  const m = useMarket();
  const sort = SORTS[ordem];

  const list = useMemo(() => {
    const term = q.trim().toUpperCase();
    // Rankings ignore illiquid funds (< R$100k/day) unless the user searches by name.
    const base = term
      ? m.rows.filter((r) => r.ticker.includes(term) || (r.segment ?? "").toUpperCase().includes(term))
      : m.rows.filter((r) => (r.liquidity ?? 0) >= 100_000 && (r.price ?? 0) > 0);
    return base
      .filter((r) => sort.pick(r) != null && (ordem !== "dy" || (r.dy ?? 0) > 0))
      .sort((a, b) => ((sort.pick(a) ?? 0) - (sort.pick(b) ?? 0)) * sort.dir);
  }, [m.rows, q, ordem, sort]);

  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const page = Math.min(pagina, pages);
  const slice = list.slice((page - 1) * PAGE, page * PAGE);
  const setSearch = (next: { ordem?: SortKey | undefined; q?: string | undefined; pagina?: number | undefined }) =>
    navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });

  return (
    <div>
      <PageHeader title="Ranking de FIIs" subtitle={m.isLoading ? "Carregando mercado…" : `${list.length} fundos`} />

      <div className="mb-4 grid gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Buscar FII"
            placeholder="Buscar ticker ou segmento (ex.: HGLG11, Logística)"
            className="pl-9"
            value={q}
            onChange={(e) => setSearch({ q: e.target.value || undefined, pagina: undefined })}
          />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {(Object.keys(SORTS) as SortKey[]).map((k) => (
            <button
              key={k}
              onClick={() => setSearch({ ordem: k === "dy" ? undefined : k, pagina: undefined })}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${ordem === k ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {SORTS[k].label}
            </button>
          ))}
        </div>
      </div>

      {m.isLoading ? (
        <SkeletonRows />
      ) : m.rows.length === 0 ? (
        <p className="surface p-6 text-sm text-muted-foreground">Não conseguimos carregar o mercado agora. Tente novamente em instantes.</p>
      ) : (
        <>
          {/* Desktop table */}
          <div className="surface hidden overflow-hidden md:block">
            <table className="w-full text-sm">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">#</th>
                  <th className="px-4 py-3">FII</th>
                  <th className="px-4 py-3 text-right">Cotação</th>
                  <th className="px-4 py-3 text-right">DY 12m</th>
                  <th className="px-4 py-3 text-right">P/VP</th>
                  <th className="px-4 py-3 text-right">Liquidez/dia</th>
                  <th className="px-4 py-3 text-right">Vacância</th>
                  <th className="px-4 py-3 text-right">Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {slice.map((r, i) => (
                  <tr key={r.ticker} className="hover:bg-secondary/30">
                    <td className="num px-4 py-3 text-muted-foreground">{(page - 1) * PAGE + i + 1}</td>
                    <td className="px-4 py-3">
                      <TickerLink ticker={r.ticker} />
                      <p className="text-xs text-muted-foreground">{r.segment ?? "—"}</p>
                    </td>
                    <td className="num px-4 py-3 text-right">{r.price != null ? formatBRL(r.price) : "—"}</td>
                    <td className="num px-4 py-3 text-right font-semibold text-gain">{formatPctValue(r.dy)}</td>
                    <td className="num px-4 py-3 text-right">{formatDecimal(r.pvp)}</td>
                    <td className="num px-4 py-3 text-right">{formatCompactBRL(r.liquidity)}</td>
                    <td className="num px-4 py-3 text-right">{(r.properties ?? 0) > 0 ? formatPctValue(r.vacancy, 1) : "—"}</td>
                    <td className="px-4 py-3 text-right"><ScoreBadge score={r.score} label={r.label} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="grid gap-2 md:hidden">
            {slice.map((r, i) => (
              <li key={r.ticker} className="surface min-w-0 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="num mr-2 text-xs text-muted-foreground">{(page - 1) * PAGE + i + 1}</span>
                    <TickerLink ticker={r.ticker} />
                    <p className="truncate text-xs text-muted-foreground">{r.segment ?? "—"}</p>
                  </div>
                  <ScoreBadge score={r.score} label={r.label} />
                </div>
                <dl className="mt-2 grid grid-cols-4 gap-1 text-[11px]">
                  <div><dt className="text-muted-foreground">Cotação</dt><dd className="num font-medium">{r.price != null ? formatDecimal(r.price) : "—"}</dd></div>
                  <div><dt className="text-muted-foreground">DY</dt><dd className="num font-semibold text-gain">{formatPctValue(r.dy, 1)}</dd></div>
                  <div><dt className="text-muted-foreground">P/VP</dt><dd className="num font-medium">{formatDecimal(r.pvp)}</dd></div>
                  <div><dt className="text-muted-foreground">Liquidez</dt><dd className="num font-medium">{formatCompactBRL(r.liquidity)}</dd></div>
                </dl>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex items-center justify-between gap-3">
            <MarketSourceNote updatedAt={m.updatedAt} stale={m.stale} />
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => setSearch({ pagina: page - 1 > 1 ? page - 1 : undefined })}>
                <ChevronLeft />
              </Button>
              <span className="num text-xs text-muted-foreground">{page}/{pages}</span>
              <Button variant="ghost" size="icon" aria-label="Próxima página" disabled={page >= pages} onClick={() => setSearch({ pagina: page + 1 })}>
                <ChevronRight />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
