import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { CirculoCategoria } from "@/components/ui/icone-categoria";
import { cidadeUf } from "@/lib/formato";
import type { DadosDemo } from "@/components/demo/design/dados";

// Apoio da tela (terceiro nível): lojas da região e pedidos do Radar. Fica depois da pergunta e do
// resultado: embaixo no celular e no tablet, ao lado no computador. Nunca disputa com a pergunta.
// Site vazio: entra também a saída para quem vende (vem da Tastemaker), como botão secundário.
export function Apoio({ dados }: { dados: DadosDemo }) {
  const { lojas, pedidos } = dados;
  return (
    <div className="flex flex-col gap-8">
      {dados.anuncios.length === 0 && (
        <section aria-labelledby="apoio-vender" className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-4">
          <div className="flex flex-col gap-1">
            <h2 id="apoio-vender" className="text-lg font-semibold text-beringela">
              Tem algo para vender?
            </h2>
            <p className="text-base text-texto-suave">Anuncie e apareça para quem procura por aqui.</p>
          </div>
          <Botao href="/anunciar" variante="secundario" tamanho="toque" larguraTotal>
            Anunciar
          </Botao>
        </section>
      )}

      {lojas.length > 0 && (
        <section aria-labelledby="apoio-lojas" className="flex flex-col gap-3">
          <h2 id="apoio-lojas" className="text-lg font-semibold text-beringela">
            Lojas da região
          </h2>
          <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-1">
            {lojas.map((l) => (
              <li key={l.slug} className="flex items-start gap-3 rounded-card border border-borda bg-cartao p-3">
                <CirculoCategoria nome="store" />
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="text-base font-semibold text-beringela">{l.nome}</span>
                  <span className="text-base text-texto-suave">
                    {l.ramo} · {cidadeUf(l.cidade, l.uf)}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-legenda text-texto-suave">
                    {l.patrocinada && <Badge variant="featured">Patrocinado</Badge>}
                    {l.verificada && (
                      <span className="inline-flex items-center gap-1 text-texto">
                        <ShieldCheck className="size-4 shrink-0 text-verde-escuro" aria-hidden />
                        Loja verificada
                      </span>
                    )}
                    <span className="tabular-nums">
                      {l.anuncios} {l.anuncios === 1 ? "anúncio" : "anúncios"}
                    </span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {pedidos.length > 0 && (
        <section aria-labelledby="apoio-pedidos" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="apoio-pedidos" className="text-lg font-semibold text-beringela">
              Pedidos no Radar
            </h2>
            <p className="text-base text-texto-suave">Gente da região pedindo. As lojas mandam ofertas.</p>
          </div>
          <ul className="grid gap-2 md:grid-cols-2 lg:grid-cols-1">
            {pedidos.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 rounded-card border border-borda bg-cartao p-3">
                <span className="text-base font-semibold text-beringela">{p.titulo}</span>
                <span className="text-base text-texto">{p.valor}</span>
                <span className="text-legenda text-texto-suave tabular-nums">
                  {cidadeUf(p.cidade, p.uf)} · há {p.haHoras} h · {p.propostas === 0 ? "sem oferta ainda" : `${p.propostas} ${p.propostas === 1 ? "oferta" : "ofertas"}`}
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
