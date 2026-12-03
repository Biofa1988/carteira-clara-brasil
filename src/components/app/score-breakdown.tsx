import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import type { RadarScoreResult, ScoreIndicatorResult } from "@/lib/fii";

function statusTone(status: ScoreIndicatorResult["status"]) {
  if (status === "ok") return "text-gain";
  if (status === "partial") return "text-warning";
  return "text-muted-foreground";
}

function statusLabel(status: ScoreIndicatorResult["status"]) {
  if (status === "ok") return "Dados suficientes";
  if (status === "partial") return "Dados parciais";
  return "Sem dados suficientes";
}

export function ScoreBreakdown({
  result,
  compact = false,
}: {
  result: RadarScoreResult;
  compact?: boolean;
}) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-2 sm:grid-cols-3">
        <SummaryCard
          title="Pontos positivos"
          icon={<CheckCircle2 className="size-4 text-gain" />}
          items={result.positives}
          empty="Nenhum ponto positivo destacado pelos dados disponíveis."
        />
        <SummaryCard
          title="Pontos de atenção"
          icon={<AlertTriangle className="size-4 text-warning" />}
          items={result.negatives}
          empty="Nenhum ponto negativo destacado pelos dados disponíveis."
        />
        <SummaryCard
          title="Sem dados suficientes"
          icon={<Info className="size-4 text-muted-foreground" />}
          items={result.missing}
          empty="Todos os indicadores tiveram algum dado disponível."
        />
      </div>

      <div className={`grid gap-2 ${compact ? "" : "md:grid-cols-2"}`}>
        {result.indicators.map((i) => (
          <article key={i.key} className="rounded-xl border border-border bg-background/40 p-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{i.label}</p>
                <p className={`text-[11px] ${statusTone(i.status)}`}>{statusLabel(i.status)}</p>
              </div>
              <div className="text-right">
                <p className="num text-sm font-semibold">
                  {i.score == null ? "—" : `${i.score}/100`}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  peso {i.weight.toFixed(1).replace(".", ",")}%
                </p>
              </div>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${i.score ?? 0}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{i.justification}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              <span className="font-medium text-foreground/80">Fonte:</span> {i.source}
            </p>
            {!compact &&
              (i.positives.length > 0 || i.negatives.length > 0 || i.missing.length > 0) && (
                <ul className="mt-2 grid gap-1 text-[11px] text-muted-foreground">
                  {i.positives.map((t, idx) => (
                    <li key={`p-${idx}`} className="text-gain">
                      + {t}
                    </li>
                  ))}
                  {i.negatives.map((t, idx) => (
                    <li key={`n-${idx}`} className="text-warning">
                      ! {t}
                    </li>
                  ))}
                  {i.missing.map((t, idx) => (
                    <li key={`m-${idx}`}>• {t}</li>
                  ))}
                </ul>
              )}
          </article>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">
        O score é um indicador quantitativo com base nos dados disponíveis. Não é recomendação de
        compra, venda ou manutenção. Indicadores sem dados suficientes não recebem pontuação
        inventada.
      </p>
    </div>
  );
}

function SummaryCard({
  title,
  icon,
  items,
  empty,
}: {
  title: string;
  icon: React.ReactNode;
  items: string[];
  empty: string;
}) {
  return (
    <div className="rounded-xl border border-border bg-background/40 p-3">
      <p className="flex items-center gap-2 text-xs font-semibold">
        {icon} {title}
      </p>
      {items.length === 0 ? (
        <p className="mt-2 text-[11px] text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-2 grid gap-1 text-[11px] text-muted-foreground">
          {items.slice(0, 4).map((item, i) => (
            <li key={i}>• {item}</li>
          ))}
          {items.length > 4 && <li>• +{items.length - 4} outros pontos</li>}
        </ul>
      )}
    </div>
  );
}
