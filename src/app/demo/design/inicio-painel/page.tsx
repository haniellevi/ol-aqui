import type { Metadata } from "next";
import { Clock, Heart, MapPin, Tag } from "lucide-react";
import estilos from "@/app/(publico)/inicio.module.css";
import { CoracaoCard } from "@/components/anuncio/coracao-card";
import { EscolhaAnuncio } from "@/components/anuncio/escolha-anuncio";
import { GradeAnuncios } from "@/components/anuncio/grade-anuncios";
import { PainelAnuncio } from "@/components/anuncio/painel-anuncio";
import { resumoDeExemplo } from "@/components/demo/design/acoes-demo";
import { dadosDemo, type AnuncioDemo } from "@/components/demo/design/dados";
import { formatarNome } from "@/lib/formatar-nome";

export const metadata: Metadata = { title: "Retrato: painel do anúncio no Início", robots: { index: false, follow: false } };

// Retrato do miolo do Início de verdade com o painel do anúncio (parte 1d), só para conferir na tela nesta
// worktree, onde o Início não abre (falta o banco). As três colunas, as duas grades e a posição do painel
// são cópia de src/app/(publico)/page.tsx: se lá mudar, aqui precisa mudar junto.
// Os anúncios são de exemplo e o resumo vem de `resumoDeExemplo` (nada lê o banco). Sem cabeçalho,
// sem busca, sem lojas e sem rodapé.
export default function RetratoPainelInicio() {
  const dados = dadosDemo("cheio");
  const destaques = dados.anuncios.filter((a) => a.destaque);
  const normais = dados.anuncios.filter((a) => !a.destaque);
  const coracao = (a: Pick<AnuncioDemo, "id" | "titulo">) => (
    <CoracaoCard anuncioId={a.id} titulo={formatarNome(a.titulo)} logado={false} inicial={false} />
  );
  return (
    <div data-comprador data-inicio className={estilos.fundo}>
      <EscolhaAnuncio
        carregar={resumoDeExemplo}
        chave="retrato"
        className="mx-auto grid w-full max-w-7xl items-start gap-3 px-4 py-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-x-4 lg:data-[painel=aberto]:grid-cols-[14rem_minmax(0,1fr)_22rem]"
      >
        <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-2">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-titulo font-semibold text-balance text-beringela [overflow-wrap:anywhere]">Anúncios em {dados.lugar}</h1>
            <p className="text-legenda text-texto-suave">{normais.length} anúncios</p>
          </div>

          <section aria-labelledby="titulo-destaques" className={`flex flex-col gap-2 ${estilos.faixaPaga}`}>
            <h2 id="titulo-destaques" className="text-lg font-semibold">Destaques perto de você</h2>
            <GradeAnuncios anuncios={destaques} acao={coracao} voltarHref="/" className={estilos.trilhoDestaques} escolhivel />
          </section>

          <section id="anuncios" aria-labelledby="titulo-recentes" className="flex scroll-mt-20 flex-col gap-3">
            <h2 id="titulo-recentes" className="text-lg font-semibold">Mais recentes em {dados.lugar}</h2>
            <GradeAnuncios
              anuncios={normais}
              prioridade={0}
              acao={coracao}
              voltarHref="/"
              escolhivel
              className="xl:grid-cols-4 lg:group-data-[painel=aberto]/escolha:grid-cols-2 xl:group-data-[painel=aberto]/escolha:grid-cols-3"
            />
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-1 rounded-card border border-borda bg-cartao p-3 text-sm text-texto-suave lg:col-start-2 lg:row-start-1">
          <p className="font-semibold text-texto">Exemplo: retrato do painel do anúncio no Início.</p>
          <p>
            De 1024 px para cima, clicar num card abre o resumo ao lado. Para ver cada estado: a geladeira demora a responder,
            o conserto de ar-condicionado dá erro, o carrinho de bebê saiu do ar e os vestidos de festa aparecem como anúncio seu.
          </p>
        </div>

        <aside className="hidden min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:flex lg:self-start">
          <nav aria-labelledby="titulo-atalhos" className="rounded-card border border-borda bg-cartao p-2">
            <h2 id="titulo-atalhos" className="px-2 pt-1 pb-1 text-legenda font-semibold tracking-wide text-texto-suave uppercase">Para você</h2>
            <ul className="flex flex-col">
              <li><span className={estilos.itemLado}><Heart className="size-5 shrink-0 text-beringela" aria-hidden />Favoritos</span></li>
              <li><span className={estilos.itemLado}><Clock className="size-5 shrink-0 text-beringela" aria-hidden />Vistos há pouco</span></li>
              <li><span className={estilos.itemLado}><Tag className="size-5 shrink-0 text-beringela" aria-hidden />Meus anúncios</span></li>
              <li><span className={estilos.itemLado}><MapPin className="size-5 shrink-0 text-beringela" aria-hidden />Trocar cidade</span></li>
            </ul>
          </nav>
        </aside>

        <p className="text-legenda text-texto-suave lg:col-start-2">Fim do exemplo. No Início de verdade, aqui fica o rodapé.</p>

        <PainelAnuncio exemplo className="lg:col-start-3 lg:row-span-3 lg:row-start-1" />
      </EscolhaAnuncio>
    </div>
  );
}
