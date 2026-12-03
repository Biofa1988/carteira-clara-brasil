import { Link } from "@tanstack/react-router";
import type { ScoreLabel } from "@/lib/fii";

const TONE: Record<ScoreLabel, string> = {
  Excelente: "bg-gain/20 text-gain border-gain/40",
  "Muito bom": "bg-gain/10 text-gain border-gain/25",
  Bom: "bg-primary/15 text-primary border-primary/30",
  Regular: "bg-warning/15 text-warning border-warning/30",
  Atenção: "bg-loss/15 text-loss border-loss/30",
};

export function ScoreBadge({
  score,
  label,
  size = "sm",
  coverage,
}: {
  score: number;
  label: ScoreLabel;
  size?: "sm" | "lg";
  coverage?: number;
}) {
  const coverageText = coverage != null ? `${Math.round(coverage * 100)}% dados` : null;
  if (size === "lg") {
    return (
      <div
        className={`inline-flex flex-col items-center rounded-2xl border px-4 py-2 ${TONE[label]}`}
      >
        <span className="num text-3xl font-semibold leading-none">{score}</span>
        <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider">{label}</span>
        {coverageText && (
          <span className="mt-0.5 text-[10px] text-muted-foreground">{coverageText}</span>
        )}
      </div>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONE[label]}`}
      title={coverageText ?? undefined}
    >
      <span className="num">{score}</span>
      <span className="hidden sm:inline">{label}</span>
    </span>
  );
}

export function TickerLink({ ticker, className = "" }: { ticker: string; className?: string }) {
  return (
    <Link
      to="/fii/$ticker"
      params={{ ticker }}
      className={`font-semibold hover:text-primary ${className}`}
    >
      {ticker}
    </Link>
  );
}

export function MarketSourceNote({
  updatedAt,
  stale,
}: {
  updatedAt: string | null;
  stale: boolean;
}) {
  return (
    <p className="text-xs text-muted-foreground">
      Indicadores: Fundamentus (atualizados diariamente)
      {updatedAt &&
        ` · consultado às ${new Date(updatedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`}
      {stale && " · fonte fora do ar, mostrando últimos dados salvos"}
    </p>
  );
}

export function SkeletonRows({ rows = 8 }: { rows?: number }) {
  return (
    <div className="grid gap-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/50" />
      ))}
    </div>
  );
}
