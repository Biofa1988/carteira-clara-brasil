import { Target } from "lucide-react";
import { ceilingStatus, dividendYieldOnPrice, priceCeiling, type CeilingStatus } from "@/lib/fii";
import { formatBRL, formatPctValue } from "@/lib/format";
import { setTargetYield, TARGET_YIELD_OPTIONS, useTargetYield } from "@/hooks/use-target-yield";

const STATUS: Record<CeilingStatus, { label: string; cls: string }> = {
  barato: { label: "Barato", cls: "bg-gain/15 text-gain border-gain/30" },
  justo: { label: "Na faixa", cls: "bg-warning/15 text-warning border-warning/30" },
  caro: { label: "Caro", cls: "bg-loss/15 text-loss border-loss/30" },
};

export function CeilingBadge({ status, className = "" }: { status: CeilingStatus | null; className?: string }) {
  if (!status) return null;
  const s = STATUS[status];
  return (
    <span className={`inline-flex items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${s.cls} ${className}`}>
      {s.label}
    </span>
  );
}

/** Small selector for the target dividend yield, shared by the pages that show the ceiling. */
export function TargetYieldControl({ className = "" }: { className?: string }) {
  const targetYield = useTargetYield();
  return (
    <label className={`flex items-center gap-2 text-xs text-muted-foreground ${className}`}>
      <Target className="size-3.5 text-primary" />
      DY alvo
      <select
        aria-label="Dividend yield alvo"
        value={targetYield}
        onChange={(e) => setTargetYield(Number(e.target.value))}
        className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-semibold text-foreground"
      >
        {TARGET_YIELD_OPTIONS.map((v) => (
          <option key={v} value={v}>
            {v}% a.a.
          </option>
        ))}
      </select>
    </label>
  );
}

/** Header block for one fund: ceiling, current yield and the barato/justo/caro badge. */
export function PriceCeilingCard({
  price,
  dividendPerShare12m,
  className = "",
}: {
  price: number | null;
  dividendPerShare12m: number | null;
  className?: string;
}) {
  const targetYield = useTargetYield();
  const ceiling = priceCeiling(dividendPerShare12m, targetYield);
  const status = ceilingStatus(price, ceiling);
  const currentYield = price != null && dividendPerShare12m != null ? dividendYieldOnPrice(dividendPerShare12m, price) : null;

  return (
    <div className={`surface p-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">Preço teto pelo seu DY alvo</h2>
          <p className="mt-1 text-xs text-muted-foreground">Calculado com os proventos dos últimos 12 meses por cota.</p>
        </div>
        <TargetYieldControl />
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Preço teto</p>
          <p className="num mt-1 flex items-center gap-2 text-2xl font-semibold">
            {ceiling != null ? formatBRL(ceiling) : "—"} <CeilingBadge status={status} />
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">DY na cotação</p>
          <p className={`num mt-1 text-2xl font-semibold ${currentYield != null && currentYield >= targetYield ? "text-gain" : ""}`}>
            {formatPctValue(currentYield, 2)}
          </p>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        {ceiling == null
          ? "Sem proventos dos últimos 12 meses para calcular o teto."
          : status === "barato"
            ? `Na cotação atual (${formatBRL(price ?? 0)}) o fundo paga o DY alvo de ${targetYield}% ou mais.`
            : status === "justo"
              ? `A cotação está até 10% acima do teto: paga um pouco menos que ${targetYield}% ao ano.`
              : `A cotação está acima do teto: para pagar ${targetYield}% ao ano, o preço precisaria cair para ${formatBRL(ceiling)}.`}
      </p>
    </div>
  );
}
