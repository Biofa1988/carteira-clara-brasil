import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Radar as RadarIcon, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useMarket } from "@/hooks/use-market";
import { useTargetYield } from "@/hooks/use-target-yield";
import { useScoreWeights, setScoreWeights, resetScoreWeights } from "@/hooks/use-score-weights";
import {
  DEFAULT_SCORE_WEIGHTS,
  SCORE_INDICATOR_META,
  ceilingStatus,
  priceCeiling,
  type ScoreIndicatorKey,
  type ScoreLabel,
} from "@/lib/fii";
import { formatBRL, formatCompactBRL, formatDecimal, formatPctValue } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/app/ui";
import { MarketSourceNote, ScoreBadge, SkeletonRows, TickerLink } from "@/components/app/market";
import { CeilingBadge, TargetYieldControl } from "@/components/app/price-ceiling";
import { ScoreBreakdown } from "@/components/app/score-breakdown";

export const Route = createFileRoute("/_authenticated/radar")({
  head: () => ({
    meta: [
      { title: "Radar de oportunidades — TrackFii" },
      {
        name: "description",
        content:
          "Avaliação de FIIs com score de 0 a 100: valuation, renda, vacância, liquidez, diversificação, qualidade dos ativos e endividamento.",
      },
      { property: "og:title", content: "Radar de oportunidades — TrackFii" },
      {
        property: "og:description",
        content:
          "Avaliação de FIIs com score de 0 a 100: valuation, renda, vacância, liquidez, diversificação, qualidade dos ativos e endividamento.",
      },
    ],
  }),
  component: Radar,
});

const LABELS: ScoreLabel[] = ["Excelente", "Muito bom", "Bom", "Regular", "Atenção"];
const KEYS = Object.keys(DEFAULT_SCORE_WEIGHTS) as ScoreIndicatorKey[];

function Radar() {
  const m = useMarket();
  const targetYield = useTargetYield();
  const weights = useScoreWeights();
  const [label, setLabel] = useState<ScoreLabel | "Todos">("Todos");
  const [segment, setSegment] = useState("Todos");
  const [limit, setLimit] = useState(30);
  const [showWeights, setShowWeights] = useState(false);

  const eligible = useMemo(
    () =>
      m.rows
        .filter((r) => r.eligible)
        .sort((a, b) => b.score - a.score || b.breakdown.coverage - a.breakdown.coverage),
    [m.rows],
  );
  const segments = useMemo(
    () => ["Todos", ...Array.from(new Set(eligible.map((r) => r.segment ?? "Outros"))).sort()],
    [eligible],
  );
  const counts = useMemo(
    () => Object.fromEntries(LABELS.map((l) => [l, eligible.filter((r) => r.label === l).length])),
    [eligible],
  );
  const list = eligible.filter(
    (r) =>
      (label === "Todos" || r.label === label) &&
      (segment === "Todos" || (r.segment ?? "Outros") === segment),
  );
  const totalWeight = KEYS.reduce((s, k) => s + (Number(weights[k]) || 0), 0);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Radar de oportunidades"
        subtitle="Score TrackFii de 0 a 100 com composição por indicador"
        action={<TargetYieldControl />}
      />

      <section className="surface-highlight p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold">
              <RadarIcon className="size-5 text-primary" /> Como o score é calculado
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              O score avalia indicadores com pesos configuráveis. Ele resume dados disponíveis, mas{" "}
              <strong className="text-foreground">não é recomendação de compra ou venda</strong>.
              Indicadores sem dados suficientes ficam explícitos e não recebem pontuação inventada.
            </p>
          </div>
          <Button variant="soft" size="sm" onClick={() => setShowWeights((v) => !v)}>
            <SlidersHorizontal className="size-4" />{" "}
            {showWeights ? "Ocultar pesos" : "Configurar pesos"}
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4 xl:grid-cols-7">
          {KEYS.map((k) => (
            <Weight
              key={k}
              w={weights[k]}
              label={SCORE_INDICATOR_META[k].label}
              hint={SCORE_INDICATOR_META[k].source}
            />
          ))}
        </div>

        {showWeights && (
          <div className="mt-4 rounded-xl border border-border bg-background/40 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">Pesos dos indicadores</p>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  Total: {totalWeight.toFixed(0)} (normalizado automaticamente)
                </span>
                <Button variant="ghost" size="sm" onClick={resetScoreWeights}>
                  <RotateCcw className="size-4" /> Padrão
                </Button>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {KEYS.map((k) => (
                <label key={k} className="grid gap-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{SCORE_INDICATOR_META[k].label}</span>
                    <span className="num text-muted-foreground">{weights[k]}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={1}
                    value={weights[k]}
                    onChange={(e) => setScoreWeights({ ...weights, [k]: Number(e.target.value) })}
                    aria-label={`Peso ${SCORE_INDICATOR_META[k].label}`}
                  />
                  <span className="text-[11px] text-muted-foreground">
                    {SCORE_INDICATOR_META[k].source}
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}

        <p className="mt-3 text-xs text-muted-foreground">
          Elegibilidade do radar: preço &gt; 0, DY 12m entre 0% e 20%, P/VP entre 0,50 e 2,00 e
          liquidez diária mínima de R$ 100 mil. A elegibilidade evita outliers óbvios; ela não
          substitui análise do fundo.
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
              {l}{" "}
              <span className="num opacity-70">{l === "Todos" ? eligible.length : counts[l]}</span>
            </button>
          ))}
        </div>
        <select
          aria-label="Segmento"
          value={segment}
          onChange={(e) => setSegment(e.target.value)}
          className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm sm:w-64"
        >
          {segments.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </div>

      {m.isLoading ? (
        <SkeletonRows />
      ) : list.length === 0 ? (
        <p className="surface p-6 text-sm text-muted-foreground">Nenhum fundo nesta faixa.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {list.slice(0, limit).map((r, i) => {
            const dividendPerShare =
              r.price != null && r.dy != null ? (r.price * r.dy) / 100 : null;
            const ceiling = priceCeiling(dividendPerShare, targetYield);
            const status = ceilingStatus(r.price, ceiling);
            return (
              <li key={r.ticker} className="surface min-w-0 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p>
                      <span className="num mr-2 text-xs text-muted-foreground">#{i + 1}</span>
                      <TickerLink ticker={r.ticker} className="text-lg" />
                    </p>
                    <p className="truncate text-xs text-muted-foreground">{r.segment ?? "—"}</p>
                    <p className="num mt-2 text-xs text-muted-foreground">
                      DY <span className="font-semibold text-gain">{formatPctValue(r.dy, 1)}</span>{" "}
                      · P/VP {formatDecimal(r.pvp)} · {formatCompactBRL(r.liquidity)}/dia
                    </p>
                    <p className="num mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      Preço teto{" "}
                      <span className="font-semibold text-foreground">
                        {ceiling != null ? formatBRL(ceiling) : "—"}
                      </span>
                      <CeilingBadge status={status} />
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Cobertura de dados: {Math.round(r.breakdown.coverage * 100)}%
                    </p>
                  </div>
                  <ScoreBadge
                    score={r.score}
                    label={r.label}
                    size="lg"
                    coverage={r.breakdown.coverage}
                  />
                </div>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {r.breakdown.indicators.map((ind) => (
                    <div
                      key={ind.key}
                      className="rounded-lg border border-border/60 bg-background/30 px-2.5 py-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-medium">{ind.label}</span>
                        <span className="num text-muted-foreground">
                          {ind.score == null ? "sem dado" : `${ind.score}/100`}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${ind.score ?? 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <details className="mt-3 rounded-xl border border-border/60 bg-background/20 p-3">
                  <summary className="cursor-pointer text-xs font-semibold text-foreground">
                    Ver composição do score
                  </summary>
                  <div className="mt-3">
                    <ScoreBreakdown result={r.breakdown} compact />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      {list.length > limit && (
        <Button
          variant="soft"
          onClick={() => setLimit((l) => l + 30)}
          className="justify-self-center"
        >
          Mostrar mais
        </Button>
      )}
      <MarketSourceNote updatedAt={m.updatedAt} stale={m.stale} />
    </div>
  );
}

function Weight({ w, label, hint }: { w: number; label: string; hint: string }) {
  return (
    <div className="rounded-xl bg-background/40 p-3">
      <p className="num text-xl font-semibold text-primary">{w.toFixed(0)}%</p>
      <p className="text-xs font-semibold leading-tight">{label}</p>
      <p className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground" title={hint}>
        {hint}
      </p>
    </div>
  );
}
