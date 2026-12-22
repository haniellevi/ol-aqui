import type { ReactNode } from "react";
import { dataPorExtenso } from "@/components/conta/resumo-plano";
import type { Gratuidade } from "@/lib/dados/gratuidade";
import type { Plano } from "@/lib/tipos";

/** A data é a mesma para todas as lojas da região, inclusive para quem chegar no último dia. */
export function GratuidadePlano({ campanha, plano, regiao, children }: {
  campanha: Gratuidade;
  plano: Pick<Plano, "nome" | "limite_anuncios" | "acesso_radar" | "propostas_radar_mes">;
  regiao?: string;
  children?: ReactNode;
}) {
  const limite = plano.limite_anuncios;
  const propostas = plano.propostas_radar_mes;
  return (
    <section aria-label="Campanha regional" className="flex min-w-0 flex-col gap-2 rounded-card bg-selecao p-3 text-sm wrap-anywhere sm:p-4">
      <div>
        <p className="font-semibold text-beringela">Para lojas {regiao ? `da região de ${regiao}` : "da sua região"}</p>
        <h2 className="text-lg font-bold text-beringela">{plano.nome} grátis até {dataPorExtenso(campanha.fim)}</h2>
      </div>
      <p>
        {limite === null ? "Anúncios sem limite." : `Até ${limite} ${limite === 1 ? "anúncio" : "anúncios"} no ar.`}
        {plano.acesso_radar && (propostas === null
          ? " Após verificar a loja, envie propostas sem limite no Radar."
          : ` Após verificar a loja, envie até ${propostas} ${propostas === 1 ? "proposta" : "propostas"} por mês no Radar.`)}
      </p>
      <p>O prazo é o mesmo para todas as lojas ativas. Sem cupom ou renovação automática. Destaques são cobrados à parte.</p>
      {children}
    </section>
  );
}
