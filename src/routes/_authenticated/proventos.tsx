import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Coins, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePortfolio } from "@/hooks/use-portfolio";
import { useIncomeSummary } from "@/hooks/use-income";
import { assetsQuery, dividendsQuery, settingsQuery, transactionsQuery } from "@/lib/queries";
import { monthLabel } from "@/lib/fii";
import { formatBRL, formatDate, formatPct } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Stat } from "@/components/app/ui";
import { DividendBars } from "@/components/app/charts";
import { DividendDialog } from "@/components/app/DividendDialog";
import { UpcomingDividends } from "@/components/app/UpcomingDividends";

export const Route = createFileRoute("/_authenticated/proventos")({
  head: () => ({
    meta: [
      { title: "Proventos — TrackFii" },
      { name: "description", content: "Histórico e projeção dos dividendos dos seus FIIs." },
      { property: "og:title", content: "Proventos — TrackFii" },
      { property: "og:description", content: "Histórico e projeção dos dividendos dos seus FIIs." },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(transactionsQuery),
      context.queryClient.ensureQueryData(assetsQuery),
      context.queryClient.ensureQueryData(dividendsQuery),
      context.queryClient.ensureQueryData(settingsQuery),
    ]),
  component: Proventos,
});

function Proventos() {
  const p = usePortfolio();
  const qc = useQueryClient();
  const income = useIncomeSummary(p);
  const months = income.months;
  const holdings = p.positions.map((x) => ({ ticker: x.ticker, quantity: x.quantity }));

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("dividends").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Provento removido");
      qc.invalidateQueries({ queryKey: ["dividends"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const grouped = p.dividends.reduce<Record<string, typeof p.dividends>>((acc, d) => {
    const k = d.pay_date.slice(0, 7);
    (acc[k] ??= []).push(d);
    return acc;
  }, {});

  const addBtn = <Button variant="hero"><Plus /> Provento</Button>;

  return (
    <div className="grid gap-6">
      <PageHeader title="Proventos" subtitle="Rendimentos recebidos dos seus fundos" action={<DividendDialog holdings={holdings} trigger={addBtn} />} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Últimos 12 meses" value={formatBRL(income.income12m)} />
        <Stat label="Renda mensal estimada" value={formatBRL(income.monthlyIncome)} hint="média dos últimos 3 meses" />
        <Stat label="Projeção 12 meses" value={formatBRL(income.monthlyIncome * 12)} />
        <Stat label="Yield on cost" value={formatPct(income.yieldOnCost)} />
      </section>

      <UpcomingDividends portfolio={p} />

      <section className="surface p-5">
        <h2 className="text-lg font-semibold">Últimos 12 meses</h2>
        <p className="mb-4 mt-1 text-xs text-muted-foreground">
          {income.source === "fund"
            ? "Proventos pagos pelos fundos, multiplicados pela sua posição atual."
            : "Proventos que você registrou. Importe a carteira da B3 ou registre fundos para usar os valores pagos."}
        </p>
        <DividendBars data={months} />
      </section>

      {p.dividends.length > 0 && (
        <section className="surface p-5">
          <h2 className="text-lg font-semibold">Proventos registrados</h2>
          <p className="mt-1 text-xs text-muted-foreground">Lançamentos manuais, como os valores que caíram na sua conta.</p>
        </section>
      )}

      {p.dividends.length === 0 ? (
        <EmptyState
          icon={<Coins className="size-6" />}
          title="Nenhum provento registrado"
          text="Registre os rendimentos que caem na sua conta para acompanhar a evolução da sua renda passiva."
          action={<DividendDialog holdings={holdings} trigger={addBtn} />}
        />
      ) : (
        <div className="grid gap-4">
          {Object.entries(grouped).map(([month, items]) => (
            <section key={month} className="surface overflow-hidden">
              <header className="flex items-center justify-between bg-muted/40 px-4 py-2.5">
                <h3 className="text-sm font-semibold capitalize">{monthLabel(month)}</h3>
                <span className="num text-sm font-semibold text-gain">
                  {formatBRL(items.reduce((s, d) => s + Number(d.amount), 0))}
                </span>
              </header>
              <ul className="divide-y divide-border">
                {items.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div>
                      <p className="font-semibold">{d.ticker}</p>
                      <p className="num text-xs text-muted-foreground">{formatDate(d.pay_date)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="num text-sm font-medium">{formatBRL(Number(d.amount))}</span>
                      <Button variant="ghost" size="icon" aria-label="Remover provento" onClick={() => confirm("Remover este provento?") && del.mutate(d.id)}>
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
