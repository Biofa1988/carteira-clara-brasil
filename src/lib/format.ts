const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const num = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const pct = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 2 });

export const formatBRL = (v: number) => brl.format(Number.isFinite(v) ? v : 0);
export const formatNumber = (v: number) => num.format(v);
export const formatPct = (v: number) => pct.format(Number.isFinite(v) ? v : 0);
export const formatSignedPct = (v: number) => `${v > 0 ? "+" : ""}${formatPct(v)}`;
export const formatDate = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const compact = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
/** R$ 1,2 mi style for large amounts. */
export const formatCompactBRL = (v: number | null | undefined) => (v == null ? "—" : `R$ ${compact.format(v)}`);
/** Value already in percent units (e.g. 10.5 → "10,50%"). */
export const formatPctValue = (v: number | null | undefined, digits = 2) =>
  v == null ? "—" : `${v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
export const formatDecimal = (v: number | null | undefined, digits = 2) =>
  v == null ? "—" : v.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const formatDateTime = (iso: string) => {
  const [d, t] = iso.split("T");
  return `${formatDate(d ?? iso)}${t ? ` ${t.slice(0, 5)}` : ""}`;
};
