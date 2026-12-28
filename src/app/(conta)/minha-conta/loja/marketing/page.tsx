import { KitLoja } from "@/components/marketing/kit-loja";
import type { Metadata } from "next";
import { AvisoSerieMetrica } from "@/components/metricas/aviso-serie";
import Link from "next/link";
import { Download, Megaphone, TrendingUp } from "lucide-react";
import { minhaVitrineCompleta, vitrineNovaAtiva } from "@/lib/dados/vitrine-completa";
import { meuMarketingLoja } from "@/lib/dados/marketing-loja";
import { minhasDicasLoja } from "@/lib/dados/painel-loja";
import { minhaSugestaoNicho, nichosDisponiveis } from "@/lib/dados/categorias-ia";
import { EscolherNicho } from "@/components/conta/revisar-categorias";
import { formatarNome } from "@/lib/formatar-nome";
import { linkLoja, preco, precoAntesValido, urlAbsoluta } from "@/lib/formato";
import { LINK_LOJA_DESEMPENHO, LINK_LOJA_MARKETING, LINK_MINHA_LOJA } from "@/lib/rotas";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { Aviso } from "@/components/conta/aviso";
import { Vazio } from "@/components/ui/vazio";
import { Botao, classesBotao } from "@/components/ui/botao";
import { BotaoNovoRascunho } from "@/components/anunciar/botao-novo-rascunho";
import { urlPasso } from "@/components/anunciar/passos";
import { CopiarLegenda } from "@/components/marketing/copiar-legenda";

export const metadata: Metadata = { title: "Meu Marketing", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function PaginaMarketing() {
  const loja = await minhaVitrineCompleta(true);
  if (!loja || loja.tipo !== "loja") {
    return <PaginaConta><TopoConta titulo="Meu Marketing" /><Vazio titulo="Você ainda não tem uma loja"
      texto="Abra sua loja para divulgar seus produtos e acompanhar o que procuram na região.">
      <Botao href="/quero-vender/loja">Abrir minha loja</Botao>
    </Vazio></PaginaConta>;
  }
  if (loja.status !== "ativa" || loja.pasta_montagem) {
    return <PaginaConta><TopoConta titulo="Meu Marketing" voltar={LINK_MINHA_LOJA} textoVoltar="Minha loja" />
      <Aviso tipo="atencao">Sua loja precisa estar ativa e com o recebimento concluído para divulgar os produtos.</Aviso>
      <Botao href={LINK_MINHA_LOJA}>Ver situação da loja</Botao></PaginaConta>;
  }
  const [dados, dicas, painelAtivo] = await Promise.all([
    meuMarketingLoja(loja.id), minhasDicasLoja(loja.id), vitrineNovaAtiva(loja.microrregiao_id).catch(() => false),
  ]);
  const nome = formatarNome(loja.nome);
  const endereco = urlAbsoluta(linkLoja(loja.slug));
  const [nicho, nichos] = dados && !dados.nicho_definido && !loja.ajudante
    ? await Promise.all([minhaSugestaoNicho(loja.id), nichosDisponiveis()]) : [null, []];
  return (
    <PaginaConta larga>
      <TopoConta titulo="Meu Marketing" voltar={LINK_MINHA_LOJA} textoVoltar="Minha loja"
        acao={painelAtivo && <Botao href={LINK_LOJA_DESEMPENHO} tamanho="toque" variante="secundario">Desempenho</Botao>} />
      <KitLoja key={loja.slug} modelo={loja.banner_modelo} cor={loja.banner_cor} nome={nome} slug={loja.slug} cidade={loja.cidade} logo={loja.logo_url} capa={loja.banner_tipo === "foto" ? loja.banner_url : null} />
      {dados === null ? <Aviso tipo="atencao">Não conseguimos carregar as recomendações agora. <Link href={LINK_LOJA_MARKETING} className="inline-flex min-h-toque items-center underline focus-visible:outline-3 focus-visible:outline-laranja-escuro">Tentar novamente</Link></Aviso> : <>
        <section aria-labelledby="titulo-criativos" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="titulo-criativos" className="flex items-center gap-2 text-lg font-semibold"><Megaphone className="size-5" aria-hidden />Artes para divulgar</h2>
            {dados.criativos.length > 0 && <p className="text-sm text-texto-suave">Destaques dos últimos {dados.dias} dias com foto e preço atuais.</p>}
          </div>
          {dados.criativos.length === 0 ? (
            <Vazio titulo="Publique um anúncio com foto" texto="Depois, baixe artes para divulgar o produto." icone={<Megaphone />}>
              <Botao href="/anunciar?lista=1" variante={nicho?.sugerido_id ? "secundario" : "primario"} tamanho="acao">Criar anúncio</Botao>
            </Vazio>
          ) : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {dados.criativos.map((anuncio) => {
              const antes = precoAntesValido(anuncio.preco_antes_centavos, anuncio.preco_centavos);
              const titulo = formatarNome(anuncio.titulo);
              const legenda = `${titulo}${anuncio.preco_centavos === null ? "" : ` por ${preco(anuncio.preco_centavos)}`} na ${nome}. Confira a disponibilidade na nossa vitrine: ${endereco}`;
              const arte = `${LINK_LOJA_MARKETING}/criativo/${anuncio.id}`;
              return <article key={anuncio.id} className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 @max-3xs/conta:-mx-2 @max-3xs/conta:px-1">
                <div className="flex items-start gap-3 @max-3xs/conta:flex-col">
                  {/* eslint-disable-next-line @next/next/no-img-element -- foto real do anúncio, sem recorte */}
                  <img src={anuncio.foto} alt="" width={96} height={96} loading="lazy" decoding="async" className="size-20 shrink-0 rounded-campo bg-fundo object-contain" />
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <h3 className="font-semibold">{titulo}</h3>
                    <p className="flex flex-wrap items-baseline gap-x-2 text-lg font-bold whitespace-nowrap text-beringela tabular-nums">{antes !== null && <del className="text-sm font-normal text-texto-suave">{preco(antes)}</del>}{preco(anuncio.preco_centavos)}</p>
                    {anuncio.motivos.length > 0 && <p className="text-sm">{anuncio.motivos.join(". ")}.</p>}
                  </div>
                </div>
                <p className="text-legenda text-texto-suave">{anuncio.visualizacoes} {anuncio.visualizacoes === 1 ? "visualização" : "visualizações"} · {anuncio.cliques} {anuncio.cliques === 1 ? "clique" : "cliques"} no WhatsApp · {anuncio.favoritos} {anuncio.favoritos === 1 ? "favorito" : "favoritos"}</p>
                <div className="mt-auto flex flex-col gap-2">
                  <details>
                    <summary className="min-h-toque cursor-pointer rounded-campo py-3 font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">Baixar arte</summary>
                    <div className="grid grid-cols-1 gap-2 @3xs/conta:grid-cols-2">
                      <a href={`${arte}?formato=feed`} download className={classesBotao("secundario", false, "", "toque")}><Download aria-hidden />Feed</a>
                      <a href={`${arte}?formato=stories`} download className={classesBotao("secundario", false, "", "toque")}><Download aria-hidden />Stories</a>
                    </div>
                  </details>
                  <CopiarLegenda texto={legenda} />
                </div>
              </article>;
            })}
          </div>}
        </section>
        <section aria-labelledby="titulo-oportunidades" className="flex flex-col gap-3 border-t border-borda pt-4">
          <div className="flex flex-col gap-1"><h2 id="titulo-oportunidades" className="flex items-center gap-2 text-lg font-semibold"><TrendingUp className="size-5" aria-hidden />O que procuram na região</h2>
            {dados.nicho_definido && dados.oportunidades.length > 0 && <p className="text-sm text-texto-suave">{dados.regiao_nome} · últimos {dados.dias} dias. Se você vende algum desses produtos, comece um rascunho.</p>}</div>
          {!dados.nicho_definido ? <div className="flex flex-col gap-3"><Aviso tipo="info">{loja.ajudante
            ? "Peça ao dono para definir o nicho da loja e receber sugestões da sua área."
            : "Escolha o nicho da loja para receber sugestões de produtos da sua área."}</Aviso>
            {!loja.ajudante && (nicho && nichos.length > 0 ? <EscolherNicho sugestao={nicho} nichos={nichos} vitrineId={loja.id} />
              : <Aviso tipo="atencao">Não conseguimos carregar os nichos agora. Atualize a página para tentar novamente.</Aviso>)}</div> : dados.oportunidades.length === 0 ?
            <Vazio titulo="Ainda não há novas sugestões para sua loja" texto="As sugestões dependem das buscas e dos pedidos da região.">
              <Botao href="/minha-conta/anuncios" tamanho="toque" variante="secundario">Meus anúncios</Botao>
            </Vazio> :
            <div className="grid gap-3 sm:grid-cols-2">{dados.oportunidades.map((o) => <article key={`${o.categoria_id}:${o.termo}`} className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 @max-3xs/conta:px-1">
              <div><h3 className="font-semibold [overflow-wrap:anywhere]">{o.termo}</h3><p className="text-legenda text-texto-suave">{o.categoria_nome}</p></div>
              <p className="text-sm">{o.buscas} {o.buscas === 1 ? "busca" : "buscas"} · {o.pedidos} {o.pedidos === 1 ? "pedido" : "pedidos"} no Radar{o.sem_resultado > 0 ? ` · ${o.sem_resultado} ${o.sem_resultado === 1 ? "busca sem resultado" : "buscas sem resultado"}` : ""}</p>
              {o.buscas + o.pedidos < 5 && <p className="text-legenda text-texto-suave">Sinal inicial, com poucos registros.</p>}
              <div className="mt-auto"><BotaoNovoRascunho variante="secundario" texto="Cadastrar produto" sugestao={{ vitrineId: loja.id, titulo: o.termo, categoriaId: o.categoria_id }} /></div>
            </article>)}</div>}
          {dados.nicho_definido && dados.oportunidades.length > 0 && <p className="text-legenda text-texto-suave">Buscas e pedidos são contagens, não pessoas. Os dados não identificam compradores.</p>}
        </section>
      </>}
      {dicas && dicas.length > 0 && <section aria-labelledby="titulo-melhorias" className="flex flex-col gap-3 border-t border-borda pt-5">
        <h2 id="titulo-melhorias" className="text-lg font-semibold">Melhorias nos seus anúncios</h2>
        {dicas.map((dica) => <Link key={dica.anuncio_id} prefetch={false} className="min-h-toque rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere] focus-visible:outline-3 focus-visible:outline-laranja-escuro @max-3xs/conta:px-1"
          href={urlPasso(dica.motivo === "sem_foto" || dica.motivo === "poucas_fotos" ? "fotos" : dica.motivo === "sem_preco" ? "preco" : "detalhes", dica.anuncio_id, true)}>
          <span className="block font-semibold">{formatarNome(dica.titulo)}</span><span className="text-sm text-texto-suave">{dica.texto}</span></Link>)}
      </section>}
      {dados && (dados.criativos.length > 0 || dados.oportunidades.length > 0) && (
        <details className="border-t border-borda">
          <summary className="min-h-toque cursor-pointer rounded-campo py-3 text-sm font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">Como interpretar os números</summary>
          <p className="text-sm">Os totais podem mudar quando um anúncio é excluído ou quando muda a forma de registrar visitas.</p>
          <AvisoSerieMetrica />
        </details>
      )}
    </PaginaConta>
  );
}
