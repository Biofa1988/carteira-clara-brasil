import { LineChart } from "lucide-react";
import { useBenchmark } from "@/hooks/use-benchmark";
import { formatSignedPct } from "@/lib/format";
import { BenchmarkLines } from "./charts";

function Return({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={`num mt-1 text-lg font-semibold ${value == null ? "" : value >= 0 ? "text-gain" : "text-loss"}`}>
        {value == null ? "—" : formatSignedPct(value)}
      </p>
    </div>
  );
}

/** Portfolio vs IFIX in the last 12 months, shown on the summary page. */
export function BenchmarkSection({ hasPositions }: { hasPositions: boolean }) {
  const q = useBenchmark(hasPositions);
  if (!hasPositions) return null;

  const points = q.data?.points ?? [];
  const last = points.at(-1);
  const portfolio = last?.portfolio ?? null;
  const ifix = last?.ifix ?? null;
  const diff = portfolio != null && ifix != null ? portfolio - ifix : null;
  const hasCurve = portfolio != null || ifix != null;

  return (
    <section className="surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <LineChart className="size-4 text-primary" /> Carteira vs IFIX
        </h2>
        <span className="text-xs text-muted-foreground">últimos 12 meses</span>
      </div>

      {q.isLoading ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Carregando histórico de cotações…</p>
      ) : !hasCurve ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {q.data?.error ?? "Sem histórico suficiente para comparar com o IFIX."}
        </p>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-3">
            <Return label="Sua carteira" value={portfolio} />
            <Return label="IFIX" value={ifix} />
            <Return label="Diferença" value={diff} />
          </div>
          <BenchmarkLines points={points} />
          <p className="mt-3 text-xs text-muted-foreground">
            Simulação com a quantidade atual de cotas, considerando proventos reinvestidos (retorno total).
            {q.data && q.data.excluded.length > 0 && (
              <> Sem histórico completo no período: {q.data.excluded.join(", ")}.</>
            )}
            {q.data?.error && <> {q.data.error}</>}
          </p>
        </>
      )}
    </section>
  );
}
