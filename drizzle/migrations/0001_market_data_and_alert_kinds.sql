CREATE TABLE public.fii_market (
  ticker text PRIMARY KEY,
  segment text,
  price numeric,
  ffo_yield numeric,
  dy_12m numeric,
  pvp numeric,
  market_value numeric,
  liquidity numeric,
  properties integer,
  cap_rate numeric,
  vacancy numeric,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.fii_market TO authenticated;
GRANT ALL ON public.fii_market TO service_role;
ALTER TABLE public.fii_market ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in users read market data" ON public.fii_market FOR SELECT TO authenticated USING (true);

ALTER TABLE public.price_alerts ADD COLUMN kind text NOT NULL DEFAULT 'price';
ALTER TABLE public.price_alerts ADD CONSTRAINT price_alerts_kind_check CHECK (kind IN ('price','dy','pvp','change'));