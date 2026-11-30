import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { BellRing, Plus, Wallet } from "lucide-react";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useDividendHistory } from "@/hooks/use-dividend-history";
import { alertsQuery, assetsQuery, dividendsQuery, settingsQuery, transactionsQuery } from "@/lib/queries";
import { goalProgress, monthlyFundDividends } from "@/lib/fii";
import { describeAlert, useAlertEvaluator } from "@/hooks/use-alert-eval";
import { formatBRL, formatPct, formatSignedPct } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState, PriceBadge, QuotesStatus, Stat } from "@/components/app/ui";
import { AllocationDonut, DividendBars } from "@/components/app/charts";
import { BenchmarkSection } from "@/components/app/BenchmarkSection";
import { UpcomingDividends } from "@/components/app/UpcomingDividends";
import { TransactionDialog } from "@/components/app/TransactionDialog";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Resumo — TrackFii" },
      { name: "description", content: "Patrimônio, rentabilidade e renda passiva da sua carteira de FIIs." },
      { property: "og:title", content: "Resumo — TrackFii" },
      { property: "og:description", content: "Patrimônio, rentabilidade e renda passiva da sua carteira de FIIs." },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(transactionsQuery),
      context.queryClient.ensureQueryData(assetsQuery),
      context.queryClient.ensureQueryData(dividendsQuery),
      context.queryClient.ensureQueryData(settingsQuery),
      context.queryClient.ensureQueryData(alertsQuery),
    ]),
  component: Dashboard,
});

function Dashboard() {
  const p = usePortfolio();
  const { data: alerts } = useSuspenseQuery(alertsQuery);
  const { totals, positions } = p;

  const evaluate = useAlertEvaluator(p);
  const triggered = alerts.filter((a) => evaluate(a).hit);
  const dividendHistory = useDividendHistory(positions.map((x) => x.ticker));

  const bySegment = Object.values(
    positions.reduce<Record<string, { name: string; value: number }>>((acc, x) => {
      const entry = (acc[x.segment] ??= { name: x.segment, value: 0 });
      entry.value += x.marketValue;
      return acc;
    }, {}),
  ).sort((a, b) => b.value - a.value);

  const months = monthlyFundDividends(
    dividendHistory.items,
    positions.map((x) => ({ ticker: x.ticker, quantity: x.quantity })),
    12,
    new Date(),
  );
  const dividends12m = months.reduce((s, m) => s + m.total, 0);
  const progress = goalProgress(totals.monthlyIncome, p.goal);

  if (positions.length === 0) {
    return (
      <div className="animate-rise">
        <h1 className="mb-6 text-2xl font-semibold md:text-3xl">Resumo</h1>
        <EmptyState
          icon={<Wallet className="size-6" />}
          title="Sua carteira está vazia"
          text="Registre sua primeira compra de FII para ver patrimônio, rentabilidade e proventos aqui."
          action={
            <TransactionDialog
              existingTickers={[]}
              trigger={<Button variant="hero"><Plus /> Adicionar primeira compra</Button>}
            />
          }
        />
      </div>
    );
  }

  return (
    <div className="grid gap-6">
      <section className="surface-highlight animate-rise p-5 md:p-7">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Patrimônio em FIIs</p>
        <p className="num mt-2 text-4xl font-semibold md:text-5xl">{formatBRL(totals.patrimony)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          <span className={totals.gain >= 0 ? "text-gain" : "text-loss"}>
            <span className="num font-semibold">{formatBRL(totals.gain)}</span> ({formatSignedPct(totals.gainPct)})
          </span>
          <span className="text-muted-foreground">Investido {formatBRL(totals.invested)}</span>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Com proventos recebidos:{" "}
          <span className={`num font-semibold ${totals.totalGain >= 0 ? "text-gain" : "text-loss"}`}>
            {formatBRL(totals.totalGain)} ({formatSignedPct(totals.totalGainPct)})
          </span>{" "}
          · {formatBRL(totals.dividendsReceived)} em proventos
        </p>
      </section>

      <QuotesStatus
        hasPositions
        className=""
        marketOpen={p.quotesState.marketOpen}
        configured={p.quotesState.configured}
        loading={p.quotesState.loading}
        errors={p.quotesState.errors}
        updatedAt={p.quotesState.updatedAt}
        onRefresh={() => p.quotesState.refetch()}
      />

      {triggered.length > 0 && (
        <Link to="/metas" className="flex items-start gap-3 rounded-xl border border-primary/40 bg-primary/10 p-4 text-sm">
          <BellRing className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <strong>{triggered.length} alerta(s) atingido(s):</strong>{" "}
            {triggered.map((a) => `${a.ticker} ${describeAlert(a)}`).join(" · ")}
          </span>
        </Link>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Renda mensal estimada" value={formatBRL(totals.monthlyIncome)} hint="média dos últimos 3 meses" />
        <Stat label="Proventos 12 meses" value={formatBRL(totals.income12m)} hint="registrados por você" />
        <Stat label="Yield on cost (12m)" value={formatPct(totals.yieldOnCost)} />
        <Stat label="Fundos na carteira" value={positions.length} />
      </section>

      <UpcomingDividends portfolio={p} compact />

      <section className="surface p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Meta de renda passiva</h2>
          <Link to="/metas" className="text-sm text-primary hover:underline">Ajustar</Link>
        </div>
        <div className="mt-4 flex items-end justify-between text-sm">
          <span className="num text-2xl font-semibold">{formatPct(progress)}</span>
          <span className="text-muted-foreground">{formatBRL(totals.monthlyIncome)} de {formatBRL(p.goal)}/mês</span>
        </div>
        <Progress value={progress * 100} className="mt-3 h-2.5" />
      </section>

      <div className="grid gap-6 lg:grid-cols-5">
        <section className="surface p-5 lg:col-span-3">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Proventos por mês</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Últimos 12 meses pagos pelos seus fundos, com a quantidade atual da carteira.
              </p>
            </div>
            <div className="text-right">
              <p className="num text-sm font-semibold text-gain">{formatBRL(dividends12m)}</p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">pago no período</p>
            </div>
          </div>
          {dividendHistory.loading ? (
            <div className="h-[220px] animate-pulse rounded-xl bg-muted/50" />
          ) : (
            <DividendBars data={months} />
          )}
          {dividendHistory.error && <p className="mt-2 text-xs text-muted-foreground">{dividendHistory.error}</p>}
          {!dividendHistory.loading && dividendHistory.items.length === 0 && (
            <p className="mt-2 text-xs text-muted-foreground">Ainda não encontrei o histórico público desses fundos.</p>
          )}
        </section>
        <section className="surface p-5 lg:col-span-2">
          <h2 className="mb-4 text-lg font-semibold">Por segmento</h2>
          <AllocationDonut data={bySegment} />
        </section>
      </div>

      <section className="surface p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Maiores posições</h2>
          <Link to="/carteira" className="text-sm text-primary hover:underline">Ver carteira</Link>
        </div>
        <ul className="divide-y divide-border">
          {positions.slice(0, 5).map((x) => (
            <li key={x.ticker} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-2 font-semibold">
                  {x.ticker} <PriceBadge source={x.priceSource} />
                </p>
                <p className="truncate text-xs text-muted-foreground">{x.segment}</p>
              </div>
              <div className="text-right">
                <p className="num font-semibold">{formatBRL(x.marketValue)}</p>
                <p className={`num text-xs ${x.totalGain >= 0 ? "text-gain" : "text-loss"}`} title="Inclui proventos recebidos">
                  {formatSignedPct(x.totalGainPct)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <BenchmarkSection hasPositions={positions.length > 0} />
    </div>
  );
}
