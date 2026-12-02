import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { computePositions, dividendsLast12m, fiiScore, fundDividendsPerShare, isRadarEligible, monthlyFundDividends, projectedMonthlyIncome, round2, scoreLabel, type TxKind } from "./fii";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const MODEL = "openai/gpt-6-astra" as const;

const INSTRUCTIONS = `Você é o TrackFii AI, assistente de Fundos Imobiliários (FIIs) brasileiros dentro do app TrackFii.
Responda sempre em português do Brasil, de forma clara e objetiva, usando Markdown simples (listas, negrito, tabelas curtas).
Use os DADOS fornecidos (carteira do usuário e indicadores de mercado) como fonte principal; diga quando um dado não estiver disponível em vez de inventar.
Valores em reais (R$). DY e vacância estão em %. Indicadores de mercado vêm do Fundamentus e podem ter atraso de um dia.
Use renda_estimada como a renda passiva projetada da carteira (média mensal e total de 12 meses) e informe a fonte; proventos_recebidos_12m são apenas os proventos que o usuário lançou manualmente, então não os trate como a renda estimada.
Score TrackFii (0–100): 40% DY, 25% liquidez, 20% P/VP, 10% cobertura FFO/DY, 5% vacância. Faixas: 90+ Excelente, 80–89 Muito bom, 70–79 Bom, 60–69 Regular, <60 Atenção.
Você explica e compara, mas não faz recomendação individual de compra ou venda; quando pertinente, lembre em uma frase curta que não é recomendação de investimento.`;

export const askAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { messages: ChatMessage[] }) => {
    const msgs = (Array.isArray(input?.messages) ? input.messages : [])
      .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
      .slice(-12)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
    if (msgs.length === 0 || msgs[msgs.length - 1]!.role !== "user") throw new Error("Envie uma pergunta.");
    return { messages: msgs };
  })
  .handler(async ({ data, context }): Promise<{ answer: string | null; error: string | null }> => {
    const sb = context.supabase;
    const [txRes, divRes, assetRes] = await Promise.all([
      sb.from("transactions").select("ticker, kind, quantity, price, fees, trade_date"),
      sb.from("dividends").select("ticker, amount, pay_date"),
      sb.from("assets").select("ticker, segment"),
    ]);
    const positions = computePositions(
      (txRes.data ?? []).map((t) => ({
        ticker: t.ticker,
        kind: t.kind as TxKind,
        quantity: Number(t.quantity),
        price: Number(t.price),
        fees: Number(t.fees),
        trade_date: t.trade_date,
      })),
    ).filter((p) => p.quantity > 0);
    const divs = (divRes.data ?? []).map((d) => ({ ticker: d.ticker, amount: Number(d.amount), pay_date: d.pay_date }));
    const today = new Date();

    // Same income source as Resumo/Carteira: the funds' public payment history applied to the current
    // position, with the registered dividends as fallback for accounts without history yet.
    const portfolioTickers = positions.map((p) => p.ticker);
    let fundDivs: { ticker: string; payDate: string | null; value: number }[] = [];
    if (portfolioTickers.length > 0) {
      try {
        const { fetchFundDividends } = await import("./market.server");
        const rows = await fetchFundDividends(portfolioTickers);
        fundDivs = rows.flatMap((r) => r.events.map((e) => ({ ticker: r.ticker, payDate: e.payDate, value: e.value })));
      } catch (e) {
        console.error("Assistant: fund dividend history failed", e);
      }
    }
    const fundMonths = monthlyFundDividends(fundDivs, positions, 12, today);
    const fromFund = fundDivs.length > 0;
    const completeMonths = fundMonths.slice(-4, -1);
    const monthlyIncome = fromFund
      ? round2(completeMonths.reduce((s, m) => s + m.total, 0) / 3)
      : projectedMonthlyIncome(divs, today);
    const income12m = fromFund ? round2(fundMonths.reduce((s, m) => s + m.total, 0)) : dividendsLast12m(divs, today);

    const mentioned = Array.from(
      new Set(data.messages.flatMap((m) => m.content.toUpperCase().match(/\b[A-Z]{4}\d{2}\b/g) ?? [])),
    ).slice(0, 15);

    const { data: marketRows } = await sb.from("fii_market").select("*");
    const market = marketRows ?? [];
    const pick = new Set([...positions.map((p) => p.ticker), ...mentioned]);
    const toFacts = (r: (typeof market)[number]) => {
      const f = { dy: n(r.dy_12m), liquidity: n(r.liquidity), pvp: n(r.pvp), ffoYield: n(r.ffo_yield), vacancy: n(r.vacancy) };
      const score = fiiScore(f);
      return {
        ticker: r.ticker,
        segmento: r.segment,
        cotacao: n(r.price),
        dy_12m: f.dy,
        pvp: f.pvp,
        liquidez_diaria: f.liquidity,
        vacancia: f.vacancy,
        ffo_yield: f.ffoYield,
        valor_mercado: n(r.market_value),
        score,
        classificacao: scoreLabel(score),
      };
    };
    const relevant = market.filter((r) => pick.has(r.ticker)).map(toFacts);
    const topRadar = market
      .filter((r) => isRadarEligible({ price: n(r.price), dy: n(r.dy_12m), liquidity: n(r.liquidity), pvp: n(r.pvp), ffoYield: n(r.ffo_yield), vacancy: n(r.vacancy) }))
      .map(toFacts)
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);

    const segmentOf = new Map((assetRes.data ?? []).map((a) => [a.ticker, a.segment]));
    const carteira = positions.map((p) => {
      const m = relevant.find((r) => r.ticker === p.ticker);
      const price = m?.cotacao ?? p.avgPrice;
      const perShare12m = fromFund ? fundDividendsPerShare(p.ticker, fundDivs, 12, today) : null;
      return {
        ticker: p.ticker,
        cotas: p.quantity,
        preco_medio: round(p.avgPrice),
        investido: round(p.invested),
        valor_atual_aprox: round(price * p.quantity),
        segmento_usuario: segmentOf.get(p.ticker) ?? null,
        proventos_recebidos_12m: dividendsLast12m(divs.filter((d) => d.ticker === p.ticker), today),
        proventos_pagos_pelo_fundo_12m: perShare12m == null ? null : round(perShare12m * p.quantity),
      };
    });

    const dados = {
      data_hoje: today.toISOString().slice(0, 10),
      renda_estimada: {
        fonte: fromFund ? "proventos pagos pelos fundos" : "proventos registrados pelo usuário",
        media_mensal_3m: monthlyIncome,
        total_12m: income12m,
      },
      carteira,
      proventos_recebidos_12m_total: dividendsLast12m(divs, today),
      ultimos_proventos: divs.sort((a, b) => b.pay_date.localeCompare(a.pay_date)).slice(0, 24),
      indicadores_fiis_citados_ou_na_carteira: relevant,
      top10_radar_trackfii: topRadar,
    };

    try {
      const { generateResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
      try {
        const res = await generateResponse({
          model: MODEL,
          instructions: `${INSTRUCTIONS}\n\nDADOS (JSON):\n${JSON.stringify(dados)}`,
          input: data.messages.map((m) => ({ role: m.role, content: m.content })),
        });
        const text = res.output
          .flatMap((o) => (o.type === "message" ? o.content : []))
          .map((c) => (c.type === "output_text" ? c.text : c.type === "refusal" ? c.refusal : ""))
          .join("")
          .trim();
        return { answer: text || "Não consegui gerar uma resposta agora.", error: null };
      } catch (e) {
        if (e instanceof GatewayError) {
          console.error("AI gateway error", e.code, e.httpStatus, e.ids);
          if (e.httpStatus === 429) return { answer: null, error: "Muitas perguntas em sequência. Aguarde um pouco e tente de novo." };
          if (e.httpStatus === 402) return { answer: null, error: "Os créditos de IA do app acabaram. Fale com o responsável pelo TrackFii." };
          return { answer: null, error: "O assistente não respondeu agora. Tente novamente." };
        }
        throw e;
      }
    } catch (e) {
      console.error("Assistant failed", e);
      return { answer: null, error: "O assistente não respondeu agora. Tente novamente." };
    }
  });

function n(v: unknown): number | null {
  return v == null ? null : Number(v);
}
function round(v: number) {
  return Math.round(v * 100) / 100;
}
