import { ShieldCheck } from "lucide-react";
import { GradeAnuncios } from "@/components/anuncio/grade-anuncios";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import type { DadosDemo } from "@/components/demo/design/dados";

// Variante "base": a matéria-prima sem desenho nenhum. Mostra tudo o que as outras variantes
// recebem (anúncios, lojas e pedidos de exemplo) com as peças oficiais, na ordem em que os dados
// chegam. Serve para conferir a bancada e como ponto de partida igual para cada skill.
export function VarianteBase({ dados }: { dados: DadosDemo }) {
  const { anuncios, lojas, pedidos, categorias, lugar } = dados;
  const comAnuncio = categorias.filter((c) => c.anuncios > 0);

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 bg-fundo px-4 py-4 text-texto">
      <header className="flex flex-col gap-1">
        <h1 className="text-titulo font-semibold text-beringela">Matéria-prima em {lugar}</h1>
        <p className="text-base text-texto-suave">
          Dados de exemplo, sem desenho. Toda variante recebe exatamente isto.
        </p>
      </header>

      <section aria-labelledby="base-anuncios" className="flex flex-col gap-3">
        <h2 id="base-anuncios" className="text-lg font-semibold text-beringela">
          Anúncios ({anuncios.length})
        </h2>
        <GradeAnuncios
          anuncios={anuncios}
          vazio={
            <Vazio titulo="Nenhum anúncio neste cenário" texto="É assim que o site está hoje: a tela precisa fazer sentido mesmo vazia.">
              <Botao href="/anunciar" variante="secundario" larguraTotal>
                Anunciar agora
              </Botao>
            </Vazio>
          }
        />
      </section>

      {comAnuncio.length > 0 && (
        <section aria-labelledby="base-categorias" className="flex flex-col gap-3">
          <h2 id="base-categorias" className="text-lg font-semibold text-beringela">
            Categorias com anúncio ({comAnuncio.length})
          </h2>
          <ul className="flex flex-wrap gap-2">
            {comAnuncio.map((c) => (
              <li key={c.slug} className="rounded-campo border border-borda bg-cartao px-3 py-2 text-base">
                {c.nome} <span className="text-texto-suave tabular-nums">· {c.anuncios}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="base-lojas" className="flex flex-col gap-3">
        <h2 id="base-lojas" className="text-lg font-semibold text-beringela">
          Lojas ({lojas.length})
        </h2>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {lojas.map((l) => (
            <li key={l.slug} className="flex flex-col gap-1 rounded-card border border-borda bg-cartao p-3">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-lg font-semibold text-beringela">{l.nome}</span>
                {l.patrocinada && <Badge variant="featured">Patrocinado</Badge>}
              </span>
              <span className="text-base text-texto-suave">
                {l.ramo} · {l.cidade} - {l.uf}
              </span>
              <span className="flex items-center gap-1 text-legenda text-texto-suave">
                {l.verificada && (
                  <>
                    <ShieldCheck className="size-4 shrink-0 text-verde-escuro" aria-hidden />
                    Loja verificada ·
                  </>
                )}
                <span className="tabular-nums">{l.anuncios} anúncios</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="base-pedidos" className="flex flex-col gap-3">
        <h2 id="base-pedidos" className="text-lg font-semibold text-beringela">
          Pedidos no Radar ({pedidos.length})
        </h2>
        {pedidos.length === 0 ? (
          <p className="text-base text-texto-suave">Nenhum pedido neste cenário.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {pedidos.map((p) => (
              <li key={p.id} className="flex flex-col gap-1 rounded-card border border-borda bg-cartao p-3">
                <span className="text-lg font-semibold text-beringela">{p.titulo}</span>
                <span className="text-base text-texto-suave">
                  {p.valor} · {p.cidade} - {p.uf}
                </span>
                <span className="text-legenda text-texto-suave tabular-nums">
                  há {p.haHoras} h · {p.propostas === 0 ? "sem proposta ainda" : `${p.propostas} propostas`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
