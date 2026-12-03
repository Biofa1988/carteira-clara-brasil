import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PortfolioHistoryPoint } from "@/lib/dashboard";
import { formatBRL, formatCompactBRL } from "@/lib/format";

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--popover-foreground)",
  fontSize: 12,
};

/**
 * Market value (real monthly closes) versus invested cost. When no close is available the chart still
 * shows the cost line and an explicit note — nothing is interpolated to fill the gap.
 */
export function PatrimonyChart({
  data,
  loading,
  error,
}: {
  data: (PortfolioHistoryPoint & { label: string })[];
  loading: boolean;
  error: string | null;
}) {
  if (loading) return <div className="h-[260px] animate-pulse rounded-xl bg-muted/50" />;

  const hasValue = data.some((d) => d.marketValue != null);
  const hasInvested = data.some((d) => d.invested > 0);
  if (!hasValue && !hasInvested) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {error ?? "Sem histórico suficiente para montar a evolução patrimonial."}
      </p>
    );
  }

  return (
    <div>
      <ResponsiveContainer width="100%" height={260}>
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            interval="preserveStartEnd"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            width={58}
            tickFormatter={(v: number) => formatCompactBRL(v)}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            formatter={(v: number, name: string) => [
              formatBRL(v),
              name === "marketValue" ? "Valor de mercado" : "Custo investido",
            ]}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Area
            type="monotone"
            dataKey="marketValue"
            name="Valor de mercado"
            stroke="var(--chart-1)"
            strokeWidth={2}
            fill="var(--chart-1)"
            fillOpacity={0.16}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="invested"
            name="Custo investido"
            stroke="var(--chart-2)"
            strokeWidth={2}
            dot={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      {!hasValue && (
        <p className="mt-2 text-xs text-muted-foreground">
          {error ?? "Sem cotações mensais para o período."} A linha de custo investido continua
          disponível, calculada a partir das suas transações.
        </p>
      )}
    </div>
  );
}
