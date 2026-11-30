import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Download, FileBarChart2 } from "lucide-react";
import { toast } from "sonner";
import { usePortfolio } from "@/hooks/use-portfolio";
import { assetsQuery, dividendsQuery, settingsQuery, transactionsQuery } from "@/lib/queries";
import {
  buildIrpfCsv,
  computeIrpf,
  type IrpfSellEvent,
  type IrpfYearSummary,
  type TxKind,
} from "@/lib/fii";
import { formatBRL, formatDate, formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Stat } from "@/components/app/ui";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/irpf")({
  head: () => ({
    meta: [
      { title: "IRPF — TrackFii" },
      { name: "description", content: "Relatório de Imposto de Renda para declaração de FIIs." },
      { property: "og:title", content: "IRPF — TrackFii" },
      { property: "og:description", content: "Relatório de Imposto de Renda para declaração de FIIs." },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(transactionsQuery),
      context.queryClient.ensureQueryData(assetsQuery),
      context.queryClient.ensureQueryData(dividendsQuery),
      context.queryClient.ensureQueryData(settingsQuery),
    ]),
  component: Irpf,
});

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function gainColor(v: number) {
  if (v > 0) return "text-gain";
  if (v < 0) return "text-loss";
  return "";
}

function SellRow({ ev }: { ev: IrpfSellEvent }) {
  return (
    <tr className="border-b border-border text-xs last:border-0">
      <td className="py-2 pr-3 text-muted-foreground">{formatDate(ev.trade_date)}</td>
      <td className="pr-3 font-semibold">{ev.ticker}</td>
      <td className="num pr-3 text-right">{formatNumber(ev.quantity)}</td>
      <td className="num pr-3 text-right">{formatBRL(ev.avgPrice)}</td>
      <td className="num pr-3 text-right">{formatBRL(ev.salePrice)}</td>
      <td className="num pr-3 text-right">{formatBRL(ev.fees)}</td>
      <td className={`num pr-3 text-right font-medium ${gainColor(ev.gain)}`}>
        {formatBRL(ev.gain)}
      </td>
      <td className={`num text-right font-semibold ${ev.taxDue > 0 ? "text-loss" : ""}`}>
        {ev.taxDue > 0 ? formatBRL(ev.taxDue) : "—"}
      </td>
    </tr>
  );
}

function Irpf() {
  const p = usePortfolio();

  const txs = p.transactions.map((t) => ({
    ticker: t.ticker,
    kind: t.kind as TxKind,
    quantity: Number(t.quantity),
    price: Number(t.price),
    fees: Number(t.fees),
    trade_date: t.trade_date,
  }));

  const divInputs = p.divInputs;
  const allSummaries = computeIrpf(txs, divInputs);

  const availableYears = allSummaries.map((s) => s.year);
  const currentYear = new Date().getFullYear();
  const defaultYear = availableYears.includes(currentYear - 1)
    ? currentYear - 1
    : (availableYears.at(-1) ?? currentYear);

  const [selectedYear, setSelectedYear] = useState<number>(defaultYear);
  const summary: IrpfYearSummary | undefined = allSummaries.find((s) => s.year === selectedYear);

  const hasData = txs.length > 0 || divInputs.length > 0;

  function handleExport() {
    if (!summary) return;
    downloadCsv(`trackfii-irpf-${summary.year}.csv`, buildIrpfCsv(summary));
    toast.success(`Relatório IRPF ${summary.year} exportado em CSV`);
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Relatório IRPF"
        subtitle="Rendimentos isentos e ganho de capital para a declaração do Imposto de Renda"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {availableYears.length > 0 && (
              <Select
                value={String(selectedYear)}
                onValueChange={(v) => setSelectedYear(Number(v))}
              >
                <SelectTrigger className="w-28">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {availableYears.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button variant="hero" onClick={handleExport} disabled={!summary}>
              <Download /> Exportar CSV
            </Button>
          </div>
        }
      />

      {!hasData ? (
        <EmptyState
          icon={<FileBarChart2 className="size-6" />}
          title="Nenhuma operação ou provento"
          text="Registre compras, vendas e proventos na carteira para gerar o relatório do IRPF."
        />
      ) : !summary ? (
        <p className="text-sm text-muted-foreground">Sem dados para o ano selecionado.</p>
      ) : (
        <>
          {/* Resumo do ano */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Proventos isentos (cód. 26)"
              value={formatBRL(summary.dividends)}
              hint="Declarar em Rendimentos Isentos"
              tone="gain"
            />
            <Stat
              label="Ganho líquido c/ vendas"
              value={formatBRL(summary.netGain)}
              hint="Após compensação de prejuízo"
              {...(summary.netGain > 0 ? { tone: "gain" as const } : {})}
            />
            <Stat
              label="IR devido (20%)"
              value={formatBRL(summary.taxDue)}
              hint="DARF — código 6015"
              {...(summary.taxDue > 0 ? { tone: "loss" as const } : {})}
            />
            <Stat
              label="Prejuízo a compensar"
              value={formatBRL(summary.carryoverLoss)}
              hint="Transportar para próximos anos"
            />
          </section>

          {/* Aviso educacional */}
          <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
            <p>
              <strong className="text-foreground">📋 Como declarar:</strong> Os proventos isentos
              vão em <em>Rendimentos Isentos e Não Tributáveis</em> (código 26). Lucros em vendas
              devem ser informados em <em>Renda Variável → Operações em Bolsa</em> e o DARF (código
              6015) recolhido <strong>até o último dia útil do mês seguinte à venda</strong>. Consulte
              sempre um contador para sua situação específica.
            </p>
          </div>

          {/* Proventos por FII */}
          {summary.dividends > 0 && (
            <section className="surface overflow-hidden">
              <header className="bg-muted/40 px-4 py-3">
                <h2 className="font-semibold">
                  Proventos isentos em {summary.year}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    — Rendimentos Isentos, cód. 26
                  </span>
                </h2>
              </header>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="py-2 pl-4 pr-3 text-left">FII</th>
                    <th className="pr-4 text-right">Valor recebido</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(summary.dividendsByTicker)
                    .sort(([, a], [, b]) => b - a)
                    .map(([ticker, amt]) => (
                      <tr key={ticker} className="border-b border-border last:border-0">
                        <td className="py-2 pl-4 pr-3 font-semibold">{ticker}</td>
                        <td className="num pr-4 text-right text-gain">{formatBRL(amt)}</td>
                      </tr>
                    ))}
                  <tr className="border-t-2 border-border">
                    <td className="py-2 pl-4 pr-3 font-bold">Total</td>
                    <td className="num pr-4 text-right font-bold text-gain">
                      {formatBRL(summary.dividends)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>
          )}

          {/* Vendas e ganho de capital */}
          {summary.sells.length > 0 && (
            <section className="surface overflow-hidden">
              <header className="bg-muted/40 px-4 py-3">
                <h2 className="font-semibold">
                  Operações de venda em {summary.year}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    — Renda Variável, alíquota 20%
                  </span>
                </h2>
              </header>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] px-4 text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="py-2 pr-3 text-left">Data</th>
                      <th className="pr-3 text-left">FII</th>
                      <th className="pr-3 text-right">Cotas</th>
                      <th className="pr-3 text-right">PM</th>
                      <th className="pr-3 text-right">Venda</th>
                      <th className="pr-3 text-right">Taxas</th>
                      <th className="pr-3 text-right">Ganho/Perda</th>
                      <th className="text-right">IR (20%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.sells.map((ev, i) => (
                      <SellRow key={i} ev={ev} />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-border text-xs font-bold">
                      <td colSpan={6} className="py-2 pr-3 text-muted-foreground">
                        Totais
                      </td>
                      <td className={`num pr-3 text-right ${gainColor(summary.netGain)}`}>
                        {formatBRL(summary.netGain)}
                      </td>
                      <td className={`num text-right ${summary.taxDue > 0 ? "text-loss" : ""}`}>
                        {summary.taxDue > 0 ? formatBRL(summary.taxDue) : "—"}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          )}

          {summary.sells.length === 0 && summary.dividends === 0 && (
            <p className="text-sm text-muted-foreground">
              Nenhuma venda nem provento registrado em {selectedYear}.
            </p>
          )}
        </>
      )}
    </div>
  );
}
