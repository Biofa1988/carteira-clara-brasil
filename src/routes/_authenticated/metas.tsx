import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { BellPlus, BellRing, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePortfolio } from "@/hooks/use-portfolio";
import { alertsQuery, assetsQuery, currentUserId, dividendsQuery, settingsQuery, transactionsQuery } from "@/lib/queries";
import { capitalNeededForGoal, goalProgress, isValidTicker, normalizeTicker, type AlertKind } from "@/lib/fii";
import { ALERT_KINDS, describeAlert, useAlertEvaluator } from "@/hooks/use-alert-eval";
import { TickerLink } from "@/components/app/market";
import { formatBRL, formatPct } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PageHeader } from "@/components/app/ui";
import { TargetYieldControl } from "@/components/app/price-ceiling";

export const Route = createFileRoute("/_authenticated/metas")({
  head: () => ({
    meta: [
      { title: "Metas e alertas — TrackFii" },
      { name: "description", content: "Defina sua meta de renda passiva e crie alertas de preço para FIIs." },
      { property: "og:title", content: "Metas e alertas — TrackFii" },
      { property: "og:description", content: "Defina sua meta de renda passiva e crie alertas de preço para FIIs." },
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
  component: Metas,
});

function Metas() {
  const p = usePortfolio();
  const qc = useQueryClient();
  const { data: alerts } = useSuspenseQuery(alertsQuery);
  const [goal, setGoal] = useState(String(p.goal));
  const [aTicker, setATicker] = useState("");
  const [aPrice, setAPrice] = useState("");
  const [aDir, setADir] = useState<"below" | "above">("below");
  const [aKind, setAKind] = useState<AlertKind>("price");
  const evaluate = useAlertEvaluator(p);

  const progress = goalProgress(p.totals.monthlyIncome, p.goal);
  const needed = capitalNeededForGoal(p.goal, p.totals.monthlyIncome, p.totals.patrimony);

  const saveGoal = useMutation({
    mutationFn: async () => {
      const g = Number(goal.replace(",", "."));
      if (!(g > 0)) throw new Error("Informe uma meta maior que zero");
      const userId = await currentUserId();
      const { error } = await supabase
        .from("user_settings")
        .upsert({ user_id: userId, monthly_income_goal: g, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Meta atualizada");
      qc.invalidateQueries({ queryKey: ["settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addAlert = useMutation({
    mutationFn: async () => {
      const t = normalizeTicker(aTicker);
      if (!isValidTicker(t)) throw new Error("Ticker inválido (ex.: MXRF11)");
      const price = Number(aPrice.replace(",", "."));
      if (!(price > 0)) throw new Error("Valor alvo inválido");
      const userId = await currentUserId();
      const direction = aKind === "price" ? aDir : aKind === "pvp" ? "below" : "above";
      const { error } = await supabase.from("price_alerts").insert({ user_id: userId, ticker: t, target_price: price, direction, kind: aKind });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Alerta criado");
      setATicker("");
      setAPrice("");
      qc.invalidateQueries({ queryKey: ["alerts"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleAlert = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase.from("price_alerts").update({ active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  const delAlert = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("price_alerts").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="grid gap-6">
      <PageHeader title="Metas e alertas" subtitle="Planeje sua renda passiva e vigie preços" />

      <section className="surface-highlight p-5 md:p-7">
        <h2 className="text-lg font-semibold">Meta de renda mensal</h2>
        <div className="mt-4 flex items-end justify-between">
          <span className="num text-4xl font-semibold">{formatPct(progress)}</span>
          <span className="text-right text-sm text-muted-foreground">
            {formatBRL(p.totals.monthlyIncome)}
            <br />de {formatBRL(p.goal)}/mês
          </span>
        </div>
        <Progress value={progress * 100} className="mt-3 h-3" />
        <p className="mt-4 text-sm text-muted-foreground">
          {needed == null
            ? "Registre proventos para estimarmos quanto falta investir."
            : needed === 0
              ? "Parabéns! Sua renda estimada já atinge a meta."
              : <>No rendimento atual, faltam cerca de <span className="num font-semibold text-foreground">{formatBRL(needed)}</span> investidos para atingir a meta.</>}
        </p>
        <form
          className="mt-5 flex items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            saveGoal.mutate();
          }}
        >
          <div className="grid flex-1 gap-2">
            <Label htmlFor="goal">Meta (R$ por mês)</Label>
            <Input id="goal" inputMode="decimal" value={goal} onChange={(e) => setGoal(e.target.value)} />
          </div>
          <Button type="submit" variant="hero" disabled={saveGoal.isPending}>Salvar</Button>
        </form>
      </section>

      <section className="surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Dividend yield alvo</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Define o preço teto de cada fundo na Carteira, no Radar e na página do FII: o máximo a pagar para receber
              esse rendimento ao ano com os proventos dos últimos 12 meses. Fica salvo neste navegador.
            </p>
          </div>
          <TargetYieldControl />
        </div>
      </section>

      <section className="surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-semibold"><BellPlus className="size-5 text-primary" /> Novo alerta</h2>
        <div className="mt-4 -mx-1 flex flex-wrap gap-2 px-1">
          {(Object.keys(ALERT_KINDS) as (keyof typeof ALERT_KINDS)[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setAKind(k)}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${aKind === k ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {ALERT_KINDS[k].label}
            </button>
          ))}
        </div>
        <form
          className={`mt-4 grid gap-3 sm:items-end ${aKind === "price" ? "sm:grid-cols-[1fr_1fr_auto_auto]" : "sm:grid-cols-[1fr_1fr_auto]"}`}
          onSubmit={(e) => {
            e.preventDefault();
            addAlert.mutate();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="al-t">Ticker</Label>
            <Input id="al-t" placeholder="HGLG11" value={aTicker} onChange={(e) => setATicker(e.target.value.toUpperCase())} required />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="al-p">
              {aKind === "price" ? "Preço alvo (R$)" : aKind === "dy" ? "DY mínimo (% ao ano)" : aKind === "pvp" ? "P/VP máximo (ex.: 0,90)" : "Oscilação mínima (%)"}
            </Label>
            <Input id="al-p" inputMode="decimal" placeholder={aKind === "dy" ? "10" : aKind === "pvp" ? "0,90" : aKind === "change" ? "5" : ""} value={aPrice} onChange={(e) => setAPrice(e.target.value)} required />
          </div>
          {aKind === "price" && (
            <ToggleGroup type="single" value={aDir} onValueChange={(v) => v && setADir(v as "below" | "above")} className="grid grid-cols-2 rounded-lg bg-muted p-1">
              <ToggleGroupItem value="below" className="data-[state=on]:bg-secondary">Cair até</ToggleGroupItem>
              <ToggleGroupItem value="above" className="data-[state=on]:bg-secondary">Subir até</ToggleGroupItem>
            </ToggleGroup>
          )}
          <Button type="submit" variant="hero" disabled={addAlert.isPending}>Criar</Button>
        </form>
        <p className="mt-3 text-xs text-muted-foreground">
          Os alertas aparecem no Resumo quando a condição é atingida. Preço e oscilação usam a cotação ao vivo; DY e P/VP usam os indicadores diários.
        </p>
      </section>

      <section className="grid gap-3">
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum alerta criado.</p>
        ) : (
          alerts.map((a) => {
            const { hit, current } = evaluate(a);
            return (
              <article key={a.id} className={`surface flex items-center justify-between gap-3 p-4 ${hit ? "shadow-glow" : ""}`}>
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-semibold">
                    {hit && <BellRing className="size-4 text-primary" />} <TickerLink ticker={a.ticker} />
                    <span className="text-sm font-normal text-muted-foreground">{describeAlert(a)}</span>
                  </p>
                  <p className="num mt-1 text-xs text-muted-foreground">
                    {current}
                    {hit && <span className="ml-2 font-semibold text-primary">Alvo atingido!</span>}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={a.active} onCheckedChange={(v) => toggleAlert.mutate({ id: a.id, active: v })} aria-label="Ativar alerta" />
                  <Button variant="ghost" size="icon" aria-label="Remover alerta" onClick={() => delAlert.mutate(a.id)}>
                    <Trash2 />
                  </Button>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
