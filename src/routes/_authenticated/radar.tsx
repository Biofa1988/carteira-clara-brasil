import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Radar as RadarIcon } from "lucide-react";
import { useMarket } from "@/hooks/use-market";
import { useTargetYield } from "@/hooks/use-target-yield";
import { ceilingStatus, priceCeiling, scoreFactors, SCORE_WEIGHTS, type ScoreLabel } from "@/lib/fii";
import { formatBRL, formatCompactBRL, formatDecimal, formatPctValue } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/app/ui";
import { MarketSourceNote, ScoreBadge, SkeletonRows, TickerLink } from "@/components/app/market";
import { CeilingBadge, TargetYieldControl } from "@/components/app/price-ceiling";

export const Route = createFileRoute("/_authenticated/radar")({
  head: () => ({
    meta: [
      { title: "Radar de oportunidades — TrackFii" },
      { name: "description", content: "FIIs classificados pelo score TrackFii: dividend yield, liquidez, P/VP, cobertura e vacância." },
      { property: "og:title", content: "Radar de oportunidades — TrackFii" },
      { property: "og:description", content: "FIIs classificados pelo score TrackFii: dividend yield, liquidez, P/VP, cobertura e vacância." },
    ],
  }),
  component: Radar,
});

const LABELS: ScoreLabel[] = ["Excelente", "Muito bom", "Bom", "Regular", "Atenção"];
const FACTORS = [
  { key: "dy", label: "DY" },
  { key: "liquidity", label: "Liquidez" },
  { key: "pvp", label: "P/VP" },
  { key: "coverage", label: "Cobertura" },
  { key: "vacancy", label: "Vacância" },
] as const;

function Radar() {
  const m = useMarket();
  const targetYield = useTargetYield();
  const [label, setLabel] = useState<ScoreLabel | "Todos">("Todos");
  const [segment, setSegment] = useState("Todos");
  const [limit, setLimit] = useState(30);

  const eligible = useMemo(() => m.rows.filter((r) => r.eligible).sort((a, b) => b.score - a.score), [m.rows]);
  const segments = useMemo(() => ["Todos", ...Array.from(new Set(eligible.map((r) => r.segment ?? "Outros"))).sort()], [eligible]);
  const counts = useMemo(() => Object.fromEntries(LABELS.map((l) => [l, eligible.filter((r) => r.label === l).length])), [eligible]);
  const list = eligible.filter((r) => (label === "Todos" || r.label === label) && (segment === "Todos" || (r.segment ?? "Outros") === segment));

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Radar de oportunidades"
        subtitle="Score próprio TrackFii de 0 a 100"
        action={<TargetYieldControl />}
      />

      <section className="surface-highlight p-5">
        <h2 className="flex items-center gap-2 font-semibold"><RadarIcon className="size-5 text-primary" /> Como o score é calculado</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
          <Weight w={SCORE_WEIGHTS.dy} label="Dividend Yield" hint="4% → 0 · 12% → máx." />
          <Weight w={SCORE_WEIGHTS.liquidity} label="Liquidez" hint="R$100 mil → R$5 mi/dia" />
          <Weight w={SCORE_WEIGHTS.pvp} label="P/VP" hint="1,20 → 0 · 0,80 → máx." />
          <Weight w={SCORE_WEIGHTS.coverage} label="Cobertura" hint="FFO ÷ dividendos pagos" />
          <Weight w={SCORE_WEIGHTS.vacancy} label="Vacância" hint="0% → máx. · 20% → 0" />
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Só entram fundos com dividendos, liquidez acima de R$100 mil por dia, DY de até 20% e P/VP entre 0,50 e 2,00 (fora disso costumam ser casos atípicos). Cobertura mede se o fundo gera caixa (FFO) suficiente para os
          dividendos que paga. Não é recomendação de investimento.
        </p>
      </section>

      <div className="grid gap-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {(["Todos", ...LABELS] as const).map((l) => (
            <button
              key={l}
              onClick={() => setLabel(l)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold ${label === l ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {l} <span className="num opacity-70">{l === "Todos" ? eligible.length : counts[l]}</span>
            </button>
          ))}
        </div>
        <select
          aria-label="Segmento"
          value={segment}
          onChange={(e) => setSegment(e.target.value)}
          className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-64"
        >
          {segments.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {m.isLoading ? (
        <SkeletonRows />
      ) : list.length === 0 ? (
        <p className="surface p-6 text-sm text-muted-foreground">Nenhum fundo nesta faixa.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {list.slice(0, limit).map((r, i) => {
            const f = scoreFactors(r);
            const dividendPerShare = r.price != null && r.dy != null ? (r.price * r.dy) / 100 : null;
            const ceiling = priceCeiling(dividendPerShare, targetYield);
            const status = ceilingStatus(r.price, ceiling);
            return (
              <li key={r.ticker} className="surface min-w-0 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p><span className="num mr-2 text-xs text-muted-foreground">#{i + 1}</span><TickerLink ticker={r.ticker} className="text-lg" /></p>
                    <p className="truncate text-xs text-muted-foreground">{r.segment ?? "—"}</p>
                    <p className="num mt-2 text-xs text-muted-foreground">
                      DY <span className="font-semibold text-gain">{formatPctValue(r.dy, 1)}</span> · P/VP {formatDecimal(r.pvp)} · {formatCompactBRL(r.liquidity)}/dia
                    </p>
                    <p className="num mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      Preço teto <span className="font-semibold text-foreground">{ceiling != null ? formatBRL(ceiling) : "—"}</span>
                      <CeilingBadge status={status} />
                    </p>
                  </div>
                  <ScoreBadge score={r.score} label={r.label} size="lg" />
                </div>
                <div className="mt-3 grid grid-cols-5 gap-2">
                  {FACTORS.map((x) => (
                    <div key={x.key}>
                      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(f[x.key] * 100)}%` }} />
                      </div>
                      <p className="mt-1 text-[10px] text-muted-foreground">{x.label}</p>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > limit && (
        <Button variant="soft" onClick={() => setLimit((l) => l + 30)} className="justify-self-center">Mostrar mais</Button>
      )}
      <MarketSourceNote updatedAt={m.updatedAt} stale={m.stale} />
    </div>
  );
}

function Weight({ w, label, hint }: { w: number; label: string; hint: string }) {
  return (
    <div className="rounded-xl bg-background/40 p-3">
      <p className="num text-xl font-semibold text-primary">{w}%</p>
      <p className="text-xs font-semibold">{label}</p>
      <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>
    </div>
  );
}
