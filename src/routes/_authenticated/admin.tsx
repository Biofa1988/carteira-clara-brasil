import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bell,
  ChevronLeft,
  ChevronRight,
  Database,
  PlugZap,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { getAdminOverview, refreshMarketNow, type AdminUser } from "@/lib/admin.functions";
import { formatDateTime, formatNumber, formatSince } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

type SortKey = "email" | "assets" | "alerts" | "createdAt" | "lastSignIn" | "lastActivity";
const PAGE_SIZE = 25;

function compareUsers(a: AdminUser, b: AdminUser, key: SortKey): number {
  if (key === "assets") return a.assets - b.assets;
  if (key === "alerts") return a.alerts - b.alerts;
  if (key === "email") return (a.email ?? "").localeCompare(b.email ?? "");
  return (a[key] ?? "").localeCompare(b[key] ?? "");
}

function SortHeader({
  label,
  column,
  activeKey,
  dir,
  onSort,
  align = "left",
}: {
  label: string;
  column: SortKey;
  activeKey: SortKey;
  dir: "asc" | "desc";
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = column === activeKey;
  const Icon = active ? (dir === "asc" ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <th className={`px-4 py-2 ${align === "right" ? "text-right" : ""}`}>
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`}
        aria-label={`Ordenar por ${label}`}
      >
        {label}
        <Icon className={`size-3 ${active ? "" : "opacity-40"}`} />
      </button>
    </th>
  );
}


function Admin() {
  const queryClient = useQueryClient();
  const fetchOverview = useServerFn(getAdminOverview);
  const refreshMarket = useServerFn(refreshMarketNow);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(0);

  const q = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () => fetchOverview(),
    retry: false,
    staleTime: 60 * 1000,
  });

  const allUsers = useMemo(() => q.data?.users ?? [], [q.data]);
  const filteredUsers = useMemo(() => {
    const term = search.trim().toLowerCase();
    const rows = term ? allUsers.filter((u) => (u.email ?? "").toLowerCase().includes(term)) : allUsers;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => compareUsers(a, b, sortKey) * dir);
  }, [allUsers, search, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = filteredUsers.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE);

  function toggleSort(key: SortKey) {
    setPage(0);
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir(key === "email" ? "asc" : "desc");
  }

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

  const { totals, market, quotesConfigured, logs } = q.data;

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
        <Stat
          label="Usaram (7 dias)"
          value={formatNumber(totals.activeByActivityLast7)}
          hint={`${formatNumber(totals.activeLast7)} acessaram no período`}
        />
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
        <header className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-4 py-3">
          <span className="flex items-center gap-2">
            <Users className="size-4" /> <h2 className="font-semibold">Usuários</h2>
            <span className="text-xs font-normal text-muted-foreground">
              {formatNumber(filteredUsers.length)} de {formatNumber(allUsers.length)}
            </span>
          </span>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Buscar por e-mail"
              aria-label="Buscar usuário por e-mail"
              className="h-8 w-56 pl-8"
            />
          </div>
        </header>
        {allUsers.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Nenhum usuário ainda.</p>
        ) : filteredUsers.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">Nenhum usuário com esse e-mail.</p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead className="border-b border-border text-left text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <SortHeader label="E-mail" column="email" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                    <th className="px-4 py-2">Login</th>
                    <SortHeader
                      label="Ativos"
                      column="assets"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      align="right"
                    />
                    <SortHeader
                      label="Alertas"
                      column="alerts"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                      align="right"
                    />
                    <SortHeader label="Cadastro" column="createdAt" activeKey={sortKey} dir={sortDir} onSort={toggleSort} />
                    <SortHeader
                      label="Último acesso"
                      column="lastSignIn"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                    />
                    <SortHeader
                      label="Última atividade"
                      column="lastActivity"
                      activeKey={sortKey}
                      dir={sortDir}
                      onSort={toggleSort}
                    />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((u) => {
                    const onlyBrowsing = u.lastActivity != null && u.lastSignIn != null && u.lastSignIn > u.lastActivity;
                    return (
                      <tr key={u.id} className="border-b border-border last:border-0">
                        <td className="max-w-[240px] truncate px-4 py-2 font-medium">{u.email ?? "—"}</td>
                        <td className="px-4 py-2 text-muted-foreground">{PROVIDERS[u.provider] ?? u.provider}</td>
                        <td className="num px-4 py-2 text-right">{formatNumber(u.assets)}</td>
                        <td className="num px-4 py-2 text-right">{formatNumber(u.alerts)}</td>
                        <td className="px-4 py-2 text-muted-foreground">{formatDateTime(u.createdAt)}</td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {u.lastSignIn ? formatDateTime(u.lastSignIn) : "—"}
                        </td>
                        <td className="px-4 py-2 text-muted-foreground">
                          {u.lastActivity ? (
                            <span title={formatDateTime(u.lastActivity)}>
                              {formatSince(u.lastActivity)}
                              {onlyBrowsing && <span className="ml-1 text-xs opacity-70">(só acesso)</span>}
                            </span>
                          ) : (
                            <span className="text-xs">sem lançamentos</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-2 text-xs text-muted-foreground">
              <span>
                Mostrando {currentPage * PAGE_SIZE + 1}–{currentPage * PAGE_SIZE + pageRows.length} de{" "}
                {formatNumber(filteredUsers.length)}
              </span>
              {pageCount > 1 && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => setPage(Math.max(0, currentPage - 1))}
                    disabled={currentPage === 0}
                    aria-label="Página anterior"
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <span className="px-1">
                    Página {currentPage + 1} de {pageCount}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8"
                    onClick={() => setPage(Math.min(pageCount - 1, currentPage + 1))}
                    disabled={currentPage >= pageCount - 1}
                    aria-label="Próxima página"
                  >
                    <ChevronRight className="size-4" />
                  </Button>
                </div>
              )}
            </div>
          </>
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
