// Pure portfolio math for FIIs — no I/O, covered by src/lib/fii.test.ts.

export type TxKind = "buy" | "sell";

export interface TxInput {
  ticker: string;
  kind: TxKind;
  quantity: number;
  price: number;
  fees: number;
  trade_date: string; // YYYY-MM-DD
}

export interface DividendInput {
  ticker: string;
  amount: number;
  pay_date: string; // YYYY-MM-DD
}

export interface Position {
  ticker: string;
  quantity: number;
  avgPrice: number;
  invested: number;
  realized: number;
}

export const SEGMENTS = [
  "Logística",
  "Shoppings",
  "Lajes corporativas",
  "Papel (recebíveis)",
  "Híbrido",
  "Fundo de fundos",
  "Renda urbana",
  "Agro",
  "Outros",
] as const;

export function normalizeTicker(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function isValidTicker(t: string): boolean {
  return /^[A-Z]{4}\d{1,2}[A-Z]?$/.test(t);
}

/** Average-price positions; sells reduce cost at the current average and book realized P/L. */
export function computePositions(txs: TxInput[]): Position[] {
  const sorted = [...txs].sort((a, b) => a.trade_date.localeCompare(b.trade_date));
  const map = new Map<string, Position>();
  for (const tx of sorted) {
    const t = normalizeTicker(tx.ticker);
    const p = map.get(t) ?? { ticker: t, quantity: 0, avgPrice: 0, invested: 0, realized: 0 };
    const qty = Number(tx.quantity);
    const price = Number(tx.price);
    const fees = Number(tx.fees) || 0;
    if (tx.kind === "buy") {
      p.invested += qty * price + fees;
      p.quantity += qty;
    } else {
      const sellQty = Math.min(qty, p.quantity);
      const avg = p.quantity > 0 ? p.invested / p.quantity : 0;
      p.realized += sellQty * price - fees - sellQty * avg;
      p.invested -= sellQty * avg;
      p.quantity -= sellQty;
    }
    p.avgPrice = p.quantity > 0 ? p.invested / p.quantity : 0;
    if (p.quantity <= 1e-9) {
      p.quantity = 0;
      p.invested = 0;
      p.avgPrice = 0;
    }
    map.set(t, p);
  }
  return [...map.values()];
}

function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const MONTHS_PT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export function monthLabel(key: string): string {
  const [y = "", m = "1"] = key.split("-");
  return `${MONTHS_PT[Number(m) - 1]}/${y.slice(2)}`;
}

/** Dividend totals for the last `months` calendar months, ending at `today`'s month. */
export function monthlyDividends(divs: DividendInput[], months: number, today: Date) {
  const keys: string[] = [];
  for (let i = months - 1; i >= 0; i--) {
    keys.push(monthKey(new Date(today.getFullYear(), today.getMonth() - i, 1)));
  }
  const totals = new Map(keys.map((k) => [k, 0]));
  for (const d of divs) {
    const k = d.pay_date.slice(0, 7);
    if (totals.has(k)) totals.set(k, (totals.get(k) ?? 0) + Number(d.amount));
  }
  return keys.map((k) => ({ month: k, label: monthLabel(k), total: round2(totals.get(k) ?? 0) }));
}

/** Estimated monthly passive income: average of the last 3 complete months (current month excluded). */
export function projectedMonthlyIncome(divs: DividendInput[], today: Date): number {
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const last3 = monthlyDividends(divs, 3, prev);
  return round2(last3.reduce((s, m) => s + m.total, 0) / 3);
}

export function dividendsLast12m(divs: DividendInput[], today: Date): number {
  return round2(monthlyDividends(divs, 12, today).reduce((s, m) => s + m.total, 0));
}

/** Fraction (0–1) of the monthly income goal reached. */
export function goalProgress(monthlyIncome: number, goal: number): number {
  if (goal <= 0) return 0;
  return Math.max(0, Math.min(1, monthlyIncome / goal));
}

/** Capital still needed to reach the goal at the portfolio's current monthly yield. */
export function capitalNeededForGoal(goal: number, monthlyIncome: number, patrimony: number): number | null {
  if (monthlyIncome <= 0 || patrimony <= 0) return null;
  const monthlyYield = monthlyIncome / patrimony;
  const needed = goal / monthlyYield - patrimony;
  return round2(Math.max(0, needed));
}

export function isAlertTriggered(direction: "above" | "below", target: number, price: number | null | undefined): boolean {
  if (price == null || !Number.isFinite(price)) return false;
  return direction === "below" ? price <= target : price >= target;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** B3 trading window used for refresh cadence: weekdays 10:00–18:00 in Brasília time (UTC−3), holidays not considered. */
export function isB3Open(now: Date): boolean {
  const brt = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  const day = brt.getUTCDay();
  if (day === 0 || day === 6) return false;
  const minutes = brt.getUTCHours() * 60 + brt.getUTCMinutes();
  return minutes >= 10 * 60 && minutes < 18 * 60;
}

/** Quote refresh interval: every minute while B3 is open, every 15 minutes otherwise. */
export function quoteRefreshMs(now: Date): number {
  return isB3Open(now) ? 60_000 : 15 * 60_000;
}
