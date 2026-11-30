import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Database, PlugZap, RefreshCw, ShieldCheck, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { getAdminOverview, refreshMarketNow } from "@/lib/admin.functions";
import { formatDateTime, formatNumber } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader, Stat } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Administração — TrackFii" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Admin,
});

const PROVIDERS: Record<string, string> = { email: "E-mail", google: "Google", lovable: "Lovable" };

function Admin() {
  const queryClient = useQueryClient();
  const fetchOverview = useServerFn(getAdminOverview);
  const refreshMarket = useServerFn(refreshMarketNow);
  const [refreshing, setRefreshing] = useState(false);

  const q = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => fetchOverview(),
    retry: false,
    staleTime: 60 * 1000,
  });

  async function onRefreshMarket() {
    setRefreshing(true);
    try {
      const r = await refreshMarket();
      toast.success(`Indicadores atualizados: ${formatNumber(r.funds)} fundos`);
      await queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["market"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível atualizar o mercado.");
    } finally {
      setRefreshing(false);
    }
  }

  if (q.isLoading) {
    return (
      <div>
        <PageHeader title="Administração" subtitle="Carregando painel…" />
      </div>
    );
  }

  if (q.error || !q.data) {
    return (
      <div>
        <PageHeader title="Administração" />
        <EmptyState
          icon={<ShieldCheck className="size-6" />}
          title="Acesso restrito"
          text="Esta área é exclusiva para administradores do TrackFii."
        />
      </div>
    );
  }

  const { users, totals, market, quotesConfigured, logs } = q.data;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Administração"
        subtitle="Visão geral de usuários, mercado e sincronizações"
        action={
          <Button variant="outline" onClick={onRefreshMarket} disabled={refreshing}>
            <RefreshCw className={refreshing ? "animate-spin" : ""} /> Atualizar mercado
          </Button>
        }
      />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Usuários" value={formatNumber(totals.users)} hint={`${formatNumber(totals.newLast30)} novos em 30 dias`} />
        <Stat label="Ativos (7 dias)" value={formatNumber(totals.activeLast7)} />
        <Stat label="Ativos cadastrados" value={formatNumber(totals.assets)} />
        <Stat label="Alertas criados" value={formatNumber(totals.alerts)} />
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        <div className="surface flex items-center gap-3 p-4">
          <Database className="size-5 shrink-0 text-primary" />
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Fundos no cache</p>
            <p className="num mt-1 font-semibold">{formatNumber(market.funds)}</p>
            <p className="text-xs text-muted-foreground">
              {market.updatedAt ? `Atualizado ${formatDateTime(market.updatedAt)}` : "Nunca atualizado"}
            </p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 p-4">
          <PlugZap className={`size-5 shrink-0 ${quotesConfigured ? "text-gain" : "text-warning"}`} />
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Cotações B3</p>
            <p className="mt-1 font-semibold">{quotesConfigured ? "Conectadas" : "Sem token"}</p>
            <p className="text-xs text-muted-foreground">{quotesConfigured ? "brapi configurada" : "Defina BRAPI_TOKEN nos secrets"}</p>
          </div>
        </div>
        <div className="surface flex items-center gap-3 p-4">
          <Bell className="size-5 shrink-0 text-primary" />
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Média por usuário</p>
            <p className="num mt-1 font-semibold">
              {totals.users ? (totals.assets / totals.users).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0"} ativos
            </p>
            <p className="text-xs text-muted-foreground">e {totals.users ? (totals.alerts / totals.users).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "0"} alertas</p>
          </div>
        </div>
      </section>

      <section className="surface overflow-hidden">
        <header className="flex items-center gap-2 bg-muted/40 px-4 py-3">
          <Users className="size-4" /> <h2 className="font-semibold">Usuários</h2>
        </header>
        {users.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Nenhum usuário ainda.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2">E-mail</th>
                  <th className="px-4 py-2">Login</th>
                  <th className="px-4 py-2">Plano</th>
                  <th className="px-4 py-2 text-right">Ativos</th>
                  <th className="px-4 py-2 text-right">Alertas</th>
                  <th className="px-4 py-2">Cadastro</th>
                  <th className="px-4 py-2">Último acesso</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-0">
                    <td className="max-w-[240px] truncate px-4 py-2 font-medium">{u.email ?? "—"}</td>
                    <td className="px-4 py-2 text-muted-foreground">{PROVIDERS[u.provider] ?? u.provider}</td>
                    <td className="px-4 py-2 text-muted-foreground">{u.plan}</td>
                    <td className="num px-4 py-2 text-right">{formatNumber(u.assets)}</td>
                    <td className="num px-4 py-2 text-right">{formatNumber(u.alerts)}</td>
                    <td className="px-4 py-2 text-muted-foreground">{formatDateTime(u.createdAt)}</td>
                    <td className="px-4 py-2 text-muted-foreground">{u.lastSignIn ? formatDateTime(u.lastSignIn) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="surface overflow-hidden">
        <header className="flex items-center gap-2 bg-muted/40 px-4 py-3">
          <Wallet className="size-4" /> <h2 className="font-semibold">Últimas sincronizações</h2>
        </header>
        {logs.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Nenhum registro de sincronização.</p>
        ) : (
          <ul className="divide-y divide-border">
            {logs.map((l) => (
              <li key={l.id} className="px-4 py-2.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className={`size-1.5 shrink-0 rounded-full ${l.ok ? "bg-gain" : "bg-loss"}`} />
                    <span className="font-medium">{l.source}</span>
                    {l.rows != null && <span className="text-xs text-muted-foreground">{formatNumber(l.rows)} linhas</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDateTime(l.created_at)}</span>
                </div>
                {l.message && <p className="mt-1 break-words text-xs text-muted-foreground">{l.message}</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
