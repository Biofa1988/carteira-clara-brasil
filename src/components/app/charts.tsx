import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatBRL, formatPct, formatSignedPct } from "@/lib/format";
import { monthLabel, type BenchmarkPoint } from "@/lib/benchmark";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--secondary)", "var(--muted-foreground)"];

const tooltipStyle = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 12,
  color: "var(--popover-foreground)",
  fontSize: 12,
};

export function DividendBars({ data, perShare = false }: { data: { label: string; total: number }[]; perShare?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} width={perShare ? 60 : 48} tickFormatter={(v: number) => (perShare ? `R$ ${v.toFixed(2).replace(".", ",")}` : `R$${Math.round(v)}`)} />
        <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.4 }} contentStyle={tooltipStyle} formatter={(v: number) => [formatBRL(v), perShare ? "Por cota" : "Proventos"]} />
        <Bar dataKey="total" radius={[6, 6, 0, 0]} fill="var(--chart-1)" />
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Total-return curves (fractions, e.g. 0.05 = +5%) for the portfolio and the IFIX. */
export function BenchmarkLines({ points }: { points: BenchmarkPoint[] }) {
  const data = points.map((p) => ({ label: monthLabel(p.month), portfolio: p.portfolio, ifix: p.ifix }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: "var(--muted-foreground)", fontSize: 11 }} interval="preserveStartEnd" />
        <YAxis
          tickLine={false}
          axisLine={false}
          tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
          width={44}
          tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
        />
        <Tooltip
          contentStyle={tooltipStyle}
          formatter={(v: number, n: string) => [formatSignedPct(v), n === "portfolio" ? "Sua carteira" : "IFIX"]}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} iconType="plainline" />
        <Line type="monotone" dataKey="portfolio" name="Sua carteira" stroke="var(--chart-1)" strokeWidth={2} dot={false} connectNulls />
        <Line type="monotone" dataKey="ifix" name="IFIX" stroke="var(--chart-5)" strokeWidth={2} dot={false} strokeDasharray="5 3" connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function AllocationDonut({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="h-48 w-48 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" stroke="var(--card)" strokeWidth={2} paddingAngle={1}>
              {data.map((_, i) => (
                <Cell key={i} fill={COLORS[i % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={tooltipStyle} formatter={(v: number, n: string) => [formatBRL(v), n]} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="grid w-full gap-2 text-sm">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
              {d.name}
            </span>
            <span className="num text-muted-foreground">{formatPct(total ? d.value / total : 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
