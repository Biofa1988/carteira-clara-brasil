import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Send, Sparkles, RotateCcw } from "lucide-react";
import { askAssistant, type ChatMessage } from "@/lib/assistant.functions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/app/ui";

export const Route = createFileRoute("/_authenticated/assistente")({
  validateSearch: (s: Record<string, unknown>): { q?: string | undefined } => ({
    q: typeof s["q"] === "string" && s["q"].trim() ? s["q"].slice(0, 300) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "TrackFii AI — assistente de FIIs" },
      {
        name: "description",
        content:
          "Pergunte sobre sua carteira, compare FIIs e entenda indicadores com o assistente TrackFii AI.",
      },
      { property: "og:title", content: "TrackFii AI — assistente de FIIs" },
      {
        property: "og:description",
        content:
          "Pergunte sobre sua carteira, compare FIIs e entenda indicadores com o assistente TrackFii AI.",
      },
    ],
  }),
  component: Assistente,
});

const SUGGESTIONS = [
  "Faça um diagnóstico mensal da minha carteira",
  "Minha carteira está concentrada em algum segmento?",
  "Como evoluíram meus dividendos nos últimos 12 meses?",
  "Compare HGLG11 e XPLG11 pelos indicadores disponíveis",
  "Quais variações relevantes devo observar nos FIIs da minha carteira?",
];

function Assistente() {
  const { q } = Route.useSearch();
  const ask = useServerFn(askAssistant);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState(q ?? "");
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const send = useMutation({
    mutationFn: (history: ChatMessage[]) => ask({ data: { messages: history } }),
    onSuccess: (res) => {
      if (res.answer) setMessages((m) => [...m, { role: "assistant", content: res.answer! }]);
      setError(res.error);
    },
    onError: () => setError("O assistente não respondeu agora. Tente novamente."),
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, send.isPending]);

  function submit(text: string) {
    const t = text.trim();
    if (!t || send.isPending) return;
    const history: ChatMessage[] = [...messages, { role: "user", content: t }];
    setMessages(history);
    setInput("");
    setError(null);
    send.mutate(history);
  }

  return (
    <div className="flex min-h-[calc(100vh-10rem)] flex-col">
      <PageHeader
        title="TrackFii AI"
        subtitle="Analista inteligente da sua carteira, com dados reais, fontes e limitações"
        action={
          <div className="flex items-center gap-2">
            <Button
              variant="soft"
              size="sm"
              onClick={() =>
                submit(
                  "Faça um diagnóstico mensal da minha carteira: resumo, concentração por segmento, evolução dos dividendos e variações relevantes, com fontes e limitações.",
                )
              }
              disabled={send.isPending}
            >
              <Sparkles className="size-4" /> Diagnóstico mensal
            </Button>
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
              >
                <RotateCcw /> Nova conversa
              </Button>
            )}
          </div>
        }
      />

      <div className="flex-1 space-y-4">
        {messages.length === 0 && (
          <div className="surface-highlight p-5">
            <p className="flex items-center gap-2 font-semibold">
              <Sparkles className="size-5 text-primary" /> Analise sua carteira com dados reais
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Posso consultar sua carteira autenticada, identificar concentração por segmento,
              analisar evolução de dividendos, comparar FIIs e apontar variações relevantes. Sempre
              informo fontes, datas e limitações — sem inventar cotações ou indicadores.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => submit(s)}
                  className="rounded-full border border-border bg-background/40 px-3 py-1.5 text-left text-xs hover:border-primary hover:text-primary"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div
              key={i}
              className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground"
            >
              {m.content}
            </div>
          ) : (
            <div
              key={i}
              className="surface max-w-full p-4 text-sm leading-relaxed [&_li]:my-0.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-2 [&_strong]:text-foreground [&_table]:my-2 [&_table]:w-full [&_td]:border-t [&_td]:border-border [&_td]:px-2 [&_td]:py-1 [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_ul]:list-disc [&_ul]:pl-5 overflow-x-auto"
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
            </div>
          ),
        )}
        {send.isPending && (
          <div className="surface inline-flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <Sparkles className="size-4 animate-pulse text-primary" /> Analisando sua carteira e o
            mercado…
          </div>
        )}
        {error && (
          <p className="rounded-xl border border-loss/30 bg-loss/10 p-3 text-sm">{error}</p>
        )}
        <div ref={endRef} className="scroll-mb-36 md:scroll-mb-24" />
      </div>

      <form
        className="sticky bottom-20 mt-4 flex items-end gap-2 rounded-2xl border border-border bg-background/95 p-2 backdrop-blur lg:bottom-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit(input);
        }}
      >
        <Textarea
          aria-label="Sua pergunta"
          rows={1}
          placeholder="Ex.: Qual FII da minha carteira paga mais?"
          className="max-h-40 min-h-10 resize-none border-0 bg-transparent focus-visible:ring-0"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit(input);
            }
          }}
        />
        <Button
          type="submit"
          variant="hero"
          size="icon"
          aria-label="Enviar"
          disabled={send.isPending || !input.trim()}
        >
          <Send />
        </Button>
      </form>
      <p className="mt-2 text-center text-[11px] text-muted-foreground">
        O assistente usa apenas dados da sua carteira autenticada e indicadores disponíveis no
        TrackFii. Informa fontes, datas e limitações. Não é recomendação de investimento e não
        inventa dados financeiros.
      </p>
    </div>
  );
}
