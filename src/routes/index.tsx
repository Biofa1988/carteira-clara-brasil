import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BellRing, Coins, PieChart, Target } from "lucide-react";
import heroImg from "@/assets/hero-fii.jpg";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/app/Logo";
import { InstallAppButton } from "@/components/app/InstallAppButton";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TrackFii — Seus FIIs em tempo real" },
      { name: "description", content: "Controle sua carteira de FIIs, registre proventos, acompanhe cotações e alcance sua meta de renda passiva." },
      { property: "og:title", content: "TrackFii — Seus FIIs em tempo real" },
      { property: "og:description", content: "Controle sua carteira de FIIs, registre proventos, acompanhe cotações e alcance sua meta de renda passiva." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: PieChart, title: "Carteira viva", text: "Preço médio, cotação do dia e rentabilidade de cada fundo." },
  { icon: Coins, title: "Proventos", text: "Histórico mês a mês e estimativa da sua renda mensal." },
  { icon: Target, title: "Meta de renda", text: "Veja quanto falta para viver de dividendos." },
  { icon: BellRing, title: "Alertas de preço", text: "Saiba quando um FII chega no preço que você quer." },
];

function Index() {
  return (
    <div className="min-h-screen">
      <section className="relative isolate overflow-hidden">
        <img src={heroImg} alt="" width={1600} height={1008} className="absolute inset-0 -z-20 h-full w-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-gradient-hero" />
        <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
          <Logo />
          <div className="flex items-center gap-2">
            <InstallAppButton variant="ghost" iconOnly />
            <Button asChild variant="soft" size="sm">
              <Link to="/auth">Entrar</Link>
            </Button>
          </div>
        </header>
        <div className="mx-auto max-w-6xl px-4 pb-20 pt-24 md:pb-32 md:pt-40">
          <p className="animate-rise text-sm font-semibold uppercase tracking-[0.2em] text-primary">Fundos imobiliários</p>
          <h1 className="mt-4 max-w-2xl animate-rise text-4xl font-semibold leading-[1.05] md:text-6xl">
            Seus FIIs, <span className="text-gradient">em tempo real.</span>
          </h1>
          <p className="mt-5 max-w-lg animate-rise text-base text-muted-foreground md:text-lg">
            Cotações da B3 ao vivo, dividendos e o crescimento da sua carteira de fundos imobiliários em um painel simples.
          </p>
          <div className="mt-8 flex animate-rise flex-wrap gap-3">
            <Button asChild variant="hero" size="lg">
              <Link to="/auth">
                Começar agora <ArrowRight />
              </Link>
            </Button>
            <InstallAppButton label="Baixar o app" size="lg" />
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-4 px-4 py-16 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <div key={f.title} className="surface p-5">
            <span className="grid size-10 place-items-center rounded-lg bg-primary/15 text-primary">
              <f.icon className="size-5" />
            </span>
            <h2 className="mt-4 text-lg font-semibold">{f.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
          </div>
        ))}
      </section>
      <footer className="border-t border-border py-8 text-center text-xs text-muted-foreground">
        TrackFii · Informações de cotação podem ter atraso. Não é recomendação de investimento.
      </footer>
    </div>
  );
}
