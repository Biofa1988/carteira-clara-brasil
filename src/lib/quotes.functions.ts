import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export interface Quote {
  price: number;
  changePercent: number | null;
  name: string | null;
  updatedAt: string | null;
}

export interface QuotesResult {
  configured: boolean;
  quotes: Record<string, Quote>;
  errors: string[];
}

const BRAPI_URL = "https://brapi.dev/api/quote";

export const getQuotes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { tickers: string[] }) => ({
    tickers: Array.from(
      new Set(
        (Array.isArray(input?.tickers) ? input.tickers : [])
          .map((t) => String(t).trim().toUpperCase())
          .filter((t) => /^[A-Z]{4}\d{1,2}[A-Z]?$/.test(t)),
      ),
    ).slice(0, 40),
  }))
  .handler(async ({ data }): Promise<QuotesResult> => {
    const token = process.env["BRAPI_TOKEN"];
    if (!token) return { configured: false, quotes: {}, errors: [] };

    const quotes: Record<string, Quote> = {};
    const errors: string[] = [];
    // Free plan allows one ticker per request.
    await Promise.all(
      data.tickers.map(async (ticker) => {
        try {
          const res = await fetch(`${BRAPI_URL}/${ticker}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!res.ok) {
            const body = await res.text();
            console.error(`Quote request failed for ${ticker} [${res.status}]: ${body}`);
            errors.push(`${ticker}: ${res.status}`);
            return;
          }
          const json = (await res.json()) as {
            results?: Array<{
              symbol: string;
              regularMarketPrice?: number;
              regularMarketChangePercent?: number;
              shortName?: string;
              longName?: string;
              regularMarketTime?: string;
            }>;
          };
          const r = json.results?.[0];
          if (r && typeof r.regularMarketPrice === "number") {
            quotes[ticker] = {
              price: r.regularMarketPrice,
              changePercent:
                typeof r.regularMarketChangePercent === "number" ? r.regularMarketChangePercent : null,
              name: r.longName ?? r.shortName ?? null,
              updatedAt: r.regularMarketTime ?? null,
            };
          } else {
            errors.push(`${ticker}: sem cotação`);
          }
        } catch (e) {
          console.error(`Quote request error for ${ticker}`, e);
          errors.push(`${ticker}: erro`);
        }
      }),
    );
    return { configured: true, quotes, errors };
  });
