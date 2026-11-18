import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  decodeLatin1,
  parseDetail,
  parseDividends,
  parseFacts,
  parseFnet,
  parseMarketTable,
  type DividendEvent,
  type FactItem,
  type FiiDetail,
  type MarketRow,
} from "./fundamentus";

const FUNDAMENTUS = "https://www.fundamentus.com.br";
const FNET = "https://fnet.bmfbovespa.com.br/fnet/publico/pesquisarGerenciadorDocumentosDados";
const HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; TrackFii/1.0)", Accept: "text/html,application/json" };
const MARKET_TTL_MS = 30 * 60 * 1000;
const TICKER_RE = /^[A-Z]{4}\d{1,2}[A-Z]?$/;

async function fetchLatin1(url: string): Promise<string> {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${url} → ${res.status}`);
  return decodeLatin1(new Uint8Array(await res.arrayBuffer()));
}

function cleanTicker(raw: unknown): string {
  const t = String(raw ?? "").trim().toUpperCase();
  if (!TICKER_RE.test(t)) throw new Error("Ticker inválido");
  return t;
}

export interface MarketResult {
  rows: MarketRow[];
  updatedAt: string | null;
  stale: boolean;
}

type DbRow = {
  ticker: string;
  segment: string | null;
  price: number | null;
  ffo_yield: number | null;
  dy_12m: number | null;
  pvp: number | null;
  market_value: number | null;
  liquidity: number | null;
  properties: number | null;
  cap_rate: number | null;
  vacancy: number | null;
  updated_at: string;
};

const n = (v: unknown) => (v == null ? null : Number(v));
function fromDb(r: DbRow): MarketRow {
  return {
    ticker: r.ticker,
    segment: r.segment,
    price: n(r.price),
    ffoYield: n(r.ffo_yield),
    dy: n(r.dy_12m),
    pvp: n(r.pvp),
    marketValue: n(r.market_value),
    liquidity: n(r.liquidity),
    properties: n(r.properties),
    capRate: n(r.cap_rate),
    vacancy: n(r.vacancy),
  };
}

/** All listed FIIs with indicators. Cached in the shared market table and refreshed from Fundamentus at most every 30 minutes. */
export const getMarket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MarketResult> => {
    const { data, error } = await context.supabase.from("fii_market").select("*");
    if (error) console.error("fii_market read failed", error);
    const cached = (data ?? []) as DbRow[];
    const newest = cached.reduce<string | null>((m, r) => (!m || r.updated_at > m ? r.updated_at : m), null);
    const fresh = newest != null && Date.now() - new Date(newest).getTime() < MARKET_TTL_MS;
    if (fresh) return { rows: cached.map(fromDb), updatedAt: newest, stale: false };

    try {
      const rows = parseMarketTable(await fetchLatin1(`${FUNDAMENTUS}/fii_resultado.php`));
      if (rows.length < 50) throw new Error(`market table looks wrong (${rows.length} rows)`);
      const now = new Date().toISOString();
      // Market data is shared, read-only for users; only the server writes it.
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { error: upErr } = await supabaseAdmin.from("fii_market").upsert(
        rows.map((r) => ({
          ticker: r.ticker,
          segment: r.segment,
          price: r.price,
          ffo_yield: r.ffoYield,
          dy_12m: r.dy,
          pvp: r.pvp,
          market_value: r.marketValue,
          liquidity: r.liquidity,
          properties: r.properties == null ? null : Math.round(r.properties),
          cap_rate: r.capRate,
          vacancy: r.vacancy,
          updated_at: now,
        })),
      );
      if (upErr) console.error("fii_market upsert failed", upErr);
      return { rows, updatedAt: now, stale: false };
    } catch (e) {
      console.error("Market refresh failed", e);
      return { rows: cached.map(fromDb), updatedAt: newest, stale: true };
    }
  });

export interface FiiDetailResult {
  detail: FiiDetail | null;
  dividends: DividendEvent[];
  facts: FactItem[];
  error: string | null;
}

/** One fund: indicators, dividend history and material facts. */
export const getFiiDetail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { ticker: string }) => ({ ticker: cleanTicker(input?.ticker) }))
  .handler(async ({ data }): Promise<FiiDetailResult> => {
    const t = data.ticker;
    const [det, div, fac] = await Promise.allSettled([
      fetchLatin1(`${FUNDAMENTUS}/detalhes.php?papel=${t}`),
      fetchLatin1(`${FUNDAMENTUS}/fii_proventos.php?papel=${t}&tipo=2`),
      fetchLatin1(`${FUNDAMENTUS}/fii_fatos_relevantes.php?papel=${t}`),
    ]);
    const detail = det.status === "fulfilled" ? parseDetail(t, det.value) : null;
    if (det.status === "rejected") console.error("detail fetch failed", det.reason);
    const found = detail && (detail.price != null || detail.name != null);
    return {
      detail: found ? detail : null,
      dividends: div.status === "fulfilled" ? parseDividends(div.value).slice(0, 60) : [],
      facts: fac.status === "fulfilled" ? parseFacts(fac.value, t).slice(0, 30) : [],
      error: det.status === "rejected" ? "Não foi possível carregar os dados agora." : found ? null : "FII não encontrado.",
    };
  });

/** Latest material facts across all FIIs (B3 Fundos.NET), optional keyword on the trading name. */
export const getMarketFacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { page?: number; keyword?: string }) => ({
    page: Math.max(0, Math.min(50, Math.floor(Number(input?.page) || 0))),
    keyword: String(input?.keyword ?? "").replace(/[^\p{L}\p{N} ]/gu, "").trim().slice(0, 40),
  }))
  .handler(async ({ data }): Promise<{ items: FactItem[]; total: number; error: string | null }> => {
    const size = 20;
    const params = new URLSearchParams({
      d: "1",
      s: String(data.page * size),
      l: String(size),
      "o[0][dataEntrega]": "desc",
      tipoFundo: "1",
      idCategoriaDocumento: "1",
      isSession: "false",
    });
    if (data.keyword) params.set("palavraChave", data.keyword);
    try {
      const res = await fetch(`${FNET}?${params}`, { headers: { ...HEADERS, "X-Requested-With": "XMLHttpRequest" } });
      if (!res.ok) throw new Error(`fnet ${res.status}`);
      const json = (await res.json()) as { data?: never[]; recordsTotal?: number };
      return { items: parseFnet(json), total: Number(json.recordsTotal ?? 0), error: null };
    } catch (e) {
      console.error("fnet fetch failed", e);
      return { items: [], total: 0, error: "A B3 não respondeu agora. Tente de novo em instantes." };
    }
  });

/** Material facts for the user's funds (one Fundamentus page per fund). */
export const getPortfolioFacts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tickers: string[] }) => ({
    tickers: Array.from(new Set((input?.tickers ?? []).map((t) => String(t).toUpperCase()).filter((t) => TICKER_RE.test(t)))).slice(0, 20),
  }))
  .handler(async ({ data }): Promise<{ items: FactItem[] }> => {
    const results = await Promise.allSettled(
      data.tickers.map(async (t) => parseFacts(await fetchLatin1(`${FUNDAMENTUS}/fii_fatos_relevantes.php?papel=${t}`), t)),
    );
    const items = results.flatMap((r) => (r.status === "fulfilled" ? r.value.slice(0, 10) : []));
    items.sort((a, b) => b.date.localeCompare(a.date));
    return { items: items.slice(0, 40) };
  });
