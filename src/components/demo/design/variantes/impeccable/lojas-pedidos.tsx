import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import type { DadosDemo } from "@/components/demo/design/dados";

// Apoio da tela: lojas da região e pedidos do Radar. Fica depois da pergunta e do resultado.
// Ao lado (computador) ou embaixo (celular e tablet). Nunca disputa com a pergunta.
export function LojasEPedidos({ dados }: { dados: DadosDemo }) {
  const { lojas, pedidos } = dados;
  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="lojas-regiao" className="flex flex-col gap-3">
        <h2 id="lojas-regiao" className="text-lg font-semibold text-beringela">
          Lojas da região
        </h2>
        <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 lg:flex lg:flex-col lg:overflow-visible">
          {lojas.map((l) => (
            <li
              key={l.slug}
              className="flex w-44 shrink-0 snap-start flex-col gap-2 rounded-card border border-borda bg-cartao p-3 md:w-auto"
            >
              <span aria-hidden className="flex size-11 items-center justify-center rounded-cheio bg-selecao text-lg font-bold text-beringela">
                {l.nome.charAt(0)}
              </span>
              <span className="text-base font-semibold text-beringela">{l.nome}</span>
              {l.patrocinada && <Badge variant="featured">Patrocinado</Badge>}
              <span className="flex flex-wrap items-center gap-x-1 text-legenda text-texto-suave">
                {l.verificada && (
                  <span className="inline-flex items-center gap-1 text-texto">
                    <ShieldCheck className="size-4 shrink-0 text-verde-escuro" aria-hidden />
                    Loja verificada
                  </span>
                )}
                <span className="tabular-nums">· {l.anuncios} anúncios</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {pedidos.length > 0 && (
        <section aria-labelledby="pedidos-radar" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="pedidos-radar" className="text-lg font-semibold text-beringela">
              Pedidos no Radar
            </h2>
            <p className="text-base text-texto-suave">Gente da região pedindo. As lojas mandam ofertas.</p>
          </div>
          <ul className="flex flex-col gap-2">
            {pedidos.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 rounded-card border border-borda bg-cartao p-3">
                <span className="text-base font-semibold text-beringela">{p.titulo}</span>
                <span className="text-base text-texto">{p.valor}</span>
                <span className="text-legenda text-texto-suave tabular-nums">
                  {p.cidade} - {p.uf} · há {p.haHoras} h · {p.propostas === 0 ? "sem oferta ainda" : `${p.propostas} ofertas`}
                </span>
              </li>
            ))}
          </ul>
          <Botao href="/radar" variante="texto" tamanho="toque" className="self-start">
            Ver todos no Radar
          </Botao>
        </section>
      )}
    </div>
  );
}
