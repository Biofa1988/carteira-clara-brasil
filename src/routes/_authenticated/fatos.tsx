import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, ExternalLink, FileText, Search } from "lucide-react";
import { getMarketFacts, getPortfolioFacts } from "@/lib/market.functions";
import { transactionsQuery } from "@/lib/queries";
import { computePositions, type TxKind } from "@/lib/fii";
import type { FactItem } from "@/lib/fundamentus";
import { formatDateTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader } from "@/components/app/ui";
import { SkeletonRows, TickerLink } from "@/components/app/market";

export const Route = createFileRoute("/_authenticated/fatos")({
  head: () => ({
    meta: [
      { title: "Fatos relevantes — TrackFii" },
      { name: "description", content: "Fatos relevantes e comunicados dos FIIs da sua carteira e de todo o mercado, direto da B3." },
      { property: "og:title", content: "Fatos relevantes — TrackFii" },
      { property: "og:description", content: "Fatos relevantes e comunicados dos FIIs da sua carteira e de todo o mercado, direto da B3." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(transactionsQuery),
  component: Fatos,
});

function Fatos() {
  const { data: txs } = useSuspenseQuery(transactionsQuery);
  const tickers = useMemo(
    () =>
      computePositions(txs.map((t) => ({ ticker: t.ticker, kind: t.kind as TxKind, quantity: Number(t.quantity), price: Number(t.price), fees: Number(t.fees), trade_date: t.trade_date })))
        .filter((p) => p.quantity > 0)
        .map((p) => p.ticker)
        .sort(),
    [txs],
  );
  const fetchPortfolio = useServerFn(getPortfolioFacts);
  const fetchMarket = useServerFn(getMarketFacts);
  const mine = useQuery({
    queryKey: ["facts", "portfolio", tickers.join(",")],
    queryFn: () => fetchPortfolio({ data: { tickers } }),
    enabled: tickers.length > 0,
    staleTime: 30 * 60 * 1000,
  });
  const [page, setPage] = useState(0);
  const [term, setTerm] = useState("");
  const [keyword, setKeyword] = useState("");
  const market = useQuery({
    queryKey: ["facts", "market", page, keyword],
    queryFn: () => fetchMarket({ data: { page, keyword } }),
    staleTime: 10 * 60 * 1000,
    placeholderData: keepPreviousData,
  });

  return (
    <div>
      <PageHeader title="Fatos relevantes" subtitle="Documentos oficiais publicados na B3" />
      <Tabs defaultValue={tickers.length ? "carteira" : "mercado"}>
        <TabsList className="mb-4">
          <TabsTrigger value="carteira">Minha carteira</TabsTrigger>
          <TabsTrigger value="mercado">Mercado</TabsTrigger>
        </TabsList>

        <TabsContent value="carteira">
          {tickers.length === 0 ? (
            <p className="surface p-6 text-sm text-muted-foreground">Adicione FIIs à carteira para ver os comunicados deles aqui.</p>
          ) : mine.isLoading ? (
            <SkeletonRows rows={6} />
          ) : (mine.data?.items.length ?? 0) === 0 ? (
            <p className="surface p-6 text-sm text-muted-foreground">Nenhum documento encontrado para {tickers.join(", ")}.</p>
          ) : (
            <FactList items={mine.data!.items} linkTicker />
          )}
        </TabsContent>

        <TabsContent value="mercado">
          <form
            className="mb-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              setPage(0);
              setKeyword(term.trim());
            }}
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input aria-label="Buscar pelo nome do fundo" className="pl-9" placeholder="Nome no pregão (ex.: KINEA, HGLG, XP LOG)" value={term} onChange={(e) => setTerm(e.target.value)} />
            </div>
            <Button type="submit" variant="soft">Buscar</Button>
          </form>
          {market.isLoading ? (
            <SkeletonRows rows={8} />
          ) : market.data?.error ? (
            <p className="surface p-6 text-sm text-muted-foreground">{market.data.error}</p>
          ) : (market.data?.items.length ?? 0) === 0 ? (
            <p className="surface p-6 text-sm text-muted-foreground">Nenhum fato relevante encontrado.</p>
          ) : (
            <>
              <FactList items={market.data!.items} />
              <div className="mt-3 flex items-center justify-end gap-2">
                <Button variant="ghost" size="icon" aria-label="Página anterior" disabled={page === 0} onClick={() => setPage((p) => p - 1)}><ChevronLeft /></Button>
                <span className="num text-xs text-muted-foreground">{page + 1}</span>
                <Button variant="ghost" size="icon" aria-label="Próxima página" disabled={(page + 1) * 20 >= (market.data?.total ?? 0)} onClick={() => setPage((p) => p + 1)}><ChevronRight /></Button>
              </div>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function FactList({ items, linkTicker = false }: { items: FactItem[]; linkTicker?: boolean }) {
  return (
    <ul className="surface divide-y divide-border">
      {items.map((f) => (
        <li key={`${f.fund}-${f.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm">
              <FileText className="size-4 shrink-0 text-primary" />
              {linkTicker && f.fund ? <TickerLink ticker={f.fund} /> : <span className="truncate font-semibold">{f.fund ?? "FII"}</span>}
              <span className="truncate text-muted-foreground">{f.kind}</span>
            </p>
            <p className="num mt-0.5 text-xs text-muted-foreground">{formatDateTime(f.date)}</p>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <a href={f.url} target="_blank" rel="noreferrer">Abrir <ExternalLink /></a>
          </Button>
        </li>
      ))}
    </ul>
  );
}
