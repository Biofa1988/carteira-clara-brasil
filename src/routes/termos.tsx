import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/app/LegalPage";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos de uso — TrackFii" },
      { name: "description", content: "Regras de uso do TrackFii, app de acompanhamento de fundos imobiliários." },
      { property: "og:title", content: "Termos de uso — TrackFii" },
      { property: "og:description", content: "Regras de uso do TrackFii, app de acompanhamento de fundos imobiliários." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Termos,
});

function Termos() {
  return (
    <LegalPage title="Termos de uso" updated="30/11/2026">
      <p>Ao usar o <strong>TrackFii</strong> você concorda com estes termos.</p>
      <h2>O que o TrackFii é</h2>
      <p>
        Uma ferramenta para organizar e acompanhar sua carteira de fundos imobiliários (FIIs). Rankings, score do radar e respostas do TrackFii AI são
        informativos e <strong>não constituem recomendação de investimento</strong>. Decisões de compra e venda são de sua responsabilidade.
      </p>
      <h2>Gratuito, sem planos</h2>
      <p>
        O TrackFii é <strong>100% gratuito</strong>: não há planos pagos, assinaturas, versão premium nem cobrança de qualquer taxa. Todos os recursos
        disponíveis no app são liberados para todos os usuários. Se isso mudar no futuro, avisaremos com antecedência.
      </p>
      <h2>Dados de mercado</h2>
      <p>
        Cotações, indicadores e documentos vêm de fontes públicas e de terceiros (brapi/B3, Fundamentus, Fundos.NET) e podem ter atrasos, falhas ou
        imprecisões. Confira informações importantes na fonte oficial antes de decidir.
      </p>
      <h2>Sua conta</h2>
      <ul>
        <li>Você é responsável pelas informações que cadastra e por manter seu acesso seguro.</li>
        <li>Não é permitido usar o app para automatizar consultas em massa ou prejudicar o serviço.</li>
        <li>Você pode excluir sua conta a qualquer momento pelo menu do app.</li>
      </ul>
      <h2>Mudanças</h2>
      <p>Podemos atualizar estes termos; a data no topo indica a versão vigente.</p>
    </LegalPage>
  );
}
