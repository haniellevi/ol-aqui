import { formatarNome } from "@/lib/formatar-nome";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { Clock, Heart, MapPin, Tag } from "lucide-react";
import { listarCategorias, totaisCategorias } from "@/lib/dados/categorias";
import { arvoreComAnuncios, enxugarArvore } from "@/lib/categorias-arvore";
import { MenuCategoriasInicio } from "@/components/categorias/menu-categorias-inicio";
import { anunciosCatalogo } from "@/lib/dados/catalogo";
import { buscarAnuncios } from "@/lib/dados/anuncios";
import { favoritosEntre } from "@/lib/dados/favoritos";
import { escolherCidade } from "./cidades/actions";
import { regiaoAtual } from "@/lib/dados/regiao";
import { meusNumeros, resumoPremiado } from "@/lib/dados/premiado";
import { seguro } from "@/lib/dados/seguro";
import { PAGINA_PUBLICA_PRONTA } from "@/lib/premiado/regras";
import { EntradaAssistente } from "@/components/assistente/entrada";
import { CampoBusca } from "@/components/busca/campo-busca";
import { lugarDaRegiao } from "@/components/busca/parametros";
import { CoracaoCard } from "@/components/anuncio/coracao-card";
import { GradeAnuncios } from "@/components/anuncio/grade-anuncios";
import { SalvarAoVoltar } from "@/components/anuncio/salvar-ao-voltar";
import { VistosRecentemente } from "@/components/anuncio/vistos-recentemente";
import { FaixaPremiado } from "@/components/premiado/faixa-premiado";
import { Botao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";
import { Vazio } from "@/components/ui/vazio";
import { carregarLojasDaRegiao, LojasDaRegiao } from "@/components/vitrine/lojas-da-regiao";
import { ControlesDestaques } from "@/components/destaques/controles-destaques";
import { LojasEmDestaque } from "@/components/destaques/lojas-em-destaque";
import { preco } from "@/lib/formato";
import { atalhoPrecoInicio, blocosHome } from "@/lib/dados/paginas";
import { CriarAnuncioInicio, RadarInicio } from "@/components/paginas/acoes-inicio";
import { RodapeInicio } from "@/components/paginas/rodape-inicio";
import type { AnuncioCard } from "@/lib/tipos";
import type { BlocoHome } from "@/lib/tipos-paginas";
import estilos from "./inicio.module.css";

// O Radar ocupa o espaço dos resultados quando ainda não há anúncios na região.
const POR_VEZ = 24;

type Filtros = { ate: number | null; menorPreco: boolean };
type Params = { pagina?: string; ate?: string; ordem?: string; salvar?: string };

/** Texto do painel (ou o de sempre, se vazio). "{lugar}" vira o nome da cidade/região. */
function textoDe(doPainel: BlocoHome["titulo"], padrao: string, lugar: string) {
  return (doPainel ?? padrao).replaceAll("{lugar}", lugar);
}

/** Endereço do Início com os filtros dados (sempre volta para a 1ª página). */
function linkFiltros(f: Filtros) {
  const p = new URLSearchParams();
  if (f.ate) p.set("ate", String(f.ate / 100));
  if (f.menorPreco) p.set("ordem", "menor_preco");
  return p.size ? `/?${p}` : "/";
}

export async function generateMetadata(): Promise<Metadata> {
  const lugar = lugarDaRegiao(await seguro(regiaoAtual, null));
  return {
    title: { absolute: `Mercado da Região · Compre e venda em ${lugar}` },
    description: `Classificados e lojas de ${lugar}. Ache carro, moto, casa, gado, móveis e serviços e chame o vendedor no WhatsApp.`,
    alternates: { canonical: "/" },
  };
}

export default async function Inicio({ searchParams }: { searchParams: Promise<Params> }) {
  // Falha de leitura: undefined (região) ou null (categorias). Sem região de verdade é null.
  const regiaoPendente = seguro(regiaoAtual, undefined);
  const sessao = auth();
  const [regiaoLida, todasLidas, blocos, params, { userId }, atalho, contagem, premiado] = await Promise.all([
    regiaoPendente, seguro(() => listarCategorias("menu"), null), blocosHome(), searchParams, sessao,
    atalhoPrecoInicio(regiaoPendente.then((r) => r?.id ?? null)),
    regiaoPendente.then((r) => r ? totaisCategorias(r.id, r.cidade) : null),
    // Mercado Premiado: com conta, os números da pessoa; visitante, o resumo da região que ele está vendo.
    sessao.then(async ({ userId: dono }) => {
      if (dono) return { conta: await meusNumeros() };
      const r = PAGINA_PUBLICA_PRONTA ? await regiaoPendente : null;
      return r ? { resumo: await resumoPremiado(r.id) } : {};
    }),
  ]);
  const logado = !!userId;
  const pagina = typeof params.pagina === "string" && /^\d{1,4}$/.test(params.pagina) ? Math.max(1, Number(params.pagina)) : 1;
  const falhaRegiao = regiaoLida === undefined;
  const regiao = regiaoLida ?? null;
  const falhaCategorias = todasLidas === null;
  const todasCategorias = todasLidas ?? [];
  const lugar = lugarDaRegiao(regiao);
  const cidade = regiao?.cidade ?? null;
  const filtros: Filtros = {
    ate: atalho && params.ate === String(atalho / 100) ? atalho : null,
    menorPreco: params.ordem === "menor_preco",
  };
  const filtrando = filtros.ate || filtros.menorPreco;

  const ativos = blocos.filter((b) => b.ativo);
  const blocoLojas = ativos.find((b) => b.chave === "lojas_regiao");
  // A contagem das categorias e a faixa de lojas não dependem dos produtos da página.
  const [normaisLidos, destaquesLidos, lojas] = await Promise.all([
    !regiao ? [] : filtrando
      ? seguro(() => buscarAnuncios({
          cidade,
          precoMax: filtros.ate,
          ordem: filtros.menorPreco ? "menor_preco" : "recentes",
          limite: POR_VEZ,
          deslocamento: (pagina - 1) * POR_VEZ,
        }).then((r) => r.anuncios), null)
      : seguro(() => anunciosCatalogo(regiao, "feed", POR_VEZ, null, (pagina - 1) * POR_VEZ), null),
    regiao && ativos.some(b => b.chave === "destaques") ? seguro(() => anunciosCatalogo(regiao, "patrocinados", 12), null) : [],
    regiao && blocoLojas ? carregarLojasDaRegiao(regiao, enxugarArvore(todasCategorias)) : null,
  ]);
  const categorias = enxugarArvore(arvoreComAnuncios(todasCategorias, contagem?.size ? contagem : null));
  // Falha de anúncios vira aviso com "Tentar de novo" (não é "sem anúncios").
  const falhaAnuncios = falhaRegiao || normaisLidos === null || destaquesLidos === null;
  const normais = normaisLidos ?? [];
  const destaques = destaquesLidos ?? [];
  const total = Number(normais[0]?.total ?? 0);
  const salvosLidos = await favoritosEntre([...normais, ...destaques].map((a) => a.id), userId);
  const salvos = salvosLidos ?? new Set<string>(); // falha de leitura: corações vazios, salvar continua funcionando
  const coracao = (a: Pick<AnuncioCard, "id" | "titulo">) => (
    <CoracaoCard anuncioId={a.id} titulo={formatarNome(a.titulo)} logado={logado} inicial={salvos.has(a.id)} />
  );

  const semOfertas = pagina === 1 && !filtrando && !normais.length && !destaques.length;
  const radar = ativos.find((b) => b.chave === "radar");
  const chamadaRadar = radar ? {
    titulo: textoDe(["Não achou?", "Não achou o que queria?"].includes(radar.titulo ?? "") ? null : radar.titulo, "Procurando algo?", lugar),
    texto: textoDe([
      "Diga o que procura no Radar e as lojas da região te chamam.",
      "Conte o que procura. As lojas podem enviar propostas, e você escolhe com quem conversar.",
      "Diga o que precisa. As lojas da região te respondem.",
    ].includes(radar.texto ?? "") ? null : radar.texto, "Diga o que você procura. Lojas da região podem responder com ofertas.", lugar),
    botao: textoDe(["Estou procurando…", "Estou procurando..."].includes(radar.botao ?? "") ? null : radar.botao, "Pedir no Radar", lugar),
  } : null;
  const radarNoVazio = semOfertas && chamadaRadar && ativos.some((b) => b.chave === "recentes");
  const tituloAnterior = blocoLojas?.titulo ?? null;
  const tituloLojas = textoDe(
    ["LOJAS DESTAQUE DA REGIÃO", "DESTAQUES DA REGIÃO", "Lojas de {lugar}", "Lojas da região"].includes(tituloAnterior ?? "") ? null : tituloAnterior,
    "Lojas da região",
    lugar,
  );
  const base = linkFiltros(filtros);
  const voltarHref = pagina > 1 ? `${base}${base.includes("?") ? "&" : "?"}pagina=${pagina}` : base;
  const linkPagina = (n: number) => {
    if (n <= 1) return `${base}#anuncios`;
    return `${base}${base.includes("?") ? "&" : "?"}pagina=${n}#anuncios`;
  };

  return (
    <div data-comprador data-inicio className={estilos.fundo}>
      {(falhaRegiao || falhaCategorias) && (
        <div role="alert" className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-3 pt-3 text-sm sm:px-4">
          <p className="min-w-0 flex-1 text-texto">Não foi possível carregar tudo agora. Confira sua internet e tente de novo.</p>
          <Botao href="/" variante="secundario" tamanho="toque">Tentar de novo</Botao>
        </div>
      )}
      <div className="border-b border-borda bg-cartao">
        <div className="barra-busca-inicio mx-auto flex w-full max-w-6xl items-center gap-2 px-3 py-1 sm:gap-3 sm:px-4 sm:py-2">
          <MenuCategoriasInicio categorias={categorias.map(({ id, slug, nome, icone }) => ({ id, slug, nome, icone }))} />
          <div className="min-w-0 flex-1">
            <CampoBusca id="busca-inicio" placeholder="Buscar" sugestoes regiao={`${regiao?.slug ?? ""}|${cidade ?? ""}`} />
          </div>
          <CriarAnuncioInicio />
        </div>
      </div>
      <FaixaPremiado {...premiado} />

      <main className="mx-auto grid w-full max-w-6xl items-start gap-2 px-3 pb-3 md:gap-5 md:px-4 md:py-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <Suspense fallback={null}>
          <SalvarAoVoltar logado={logado} />
        </Suspense>

        <div className="flex min-w-0 flex-col gap-2 md:gap-3 lg:col-start-2 lg:row-start-2">
          <div className="flex flex-col md:gap-3">
            <div className="flex flex-wrap items-center gap-x-2 md:gap-x-3">
              <div className="min-w-0 flex-1 basis-36 leading-5 md:contents">
                <h1 id="titulo-inicio" className="inline text-lg font-semibold [overflow-wrap:anywhere] text-beringela md:text-vitrine md:font-bold">
                  Anúncios em {lugar}
                </h1>
                {total > 0 && (
                  <span className="text-legenda text-texto-suave tabular-nums md:text-rotulo">
                    <span className="ml-1 md:hidden" aria-hidden>({total.toLocaleString("pt-BR")})</span>
                    <span className="sr-only md:not-sr-only">{total.toLocaleString("pt-BR")} {total === 1 ? "anúncio" : "anúncios"}</span>
                  </span>
                )}
              </div>
              <EntradaAssistente dono={userId} />
            </div>
            {!semOfertas && <div role="group" aria-label="Filtros rápidos" className="flex gap-2 overflow-x-auto md:flex-wrap md:pb-1 max-md:[&>a]:grow max-md:[&>a]:justify-center max-md:[&>a]:px-1.5">
              {atalho !== null && (
                <Chip prefetch={false} href={linkFiltros({ ...filtros, ate: filtros.ate ? null : atalho })} ativo={!!filtros.ate} tamanho="toque" scroll={false}>
                  Até {preco(atalho)}
                </Chip>
              )}
              <Chip prefetch={false} href={linkFiltros({ ...filtros, menorPreco: !filtros.menorPreco })} ativo={filtros.menorPreco} tamanho="toque" scroll={false}>
                Menor preço
              </Chip>
              {filtrando && normais.length > 0 && (
                <Link prefetch={false} href="/" scroll={false} className="inline-flex min-h-toque shrink-0 items-center rounded-campo px-2 text-rotulo font-semibold text-laranja-escuro underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                  Limpar filtros
                </Link>
              )}
            </div>}
          </div>

          {ativos.map((bloco) => {
            switch (bloco.chave) {
              case "destaques":
                return destaques.length > 0 ? (
                  <section key={bloco.chave} aria-labelledby="titulo-destaques" className={`flex min-w-0 flex-col ${estilos.faixaPaga}`}>
                    <div className="flex min-h-toque items-center justify-between gap-2">
                      <h2 id="titulo-destaques" className="min-w-0 text-base font-semibold [overflow-wrap:anywhere] text-beringela md:text-lg">
                        {textoDe(bloco.titulo, "Destaques perto de você", lugar)}
                      </h2>
                      {destaques.length > 1 && <ControlesDestaques />}
                    </div>
                    <GradeAnuncios id="trilho-destaques" anuncios={destaques} acao={coracao} voltarHref={voltarHref} className={estilos.trilhoDestaques} />
                  </section>
                ) : null;

              case "lojas_destaque":
                // Um bloco de lojas por tela (DESIGN.md, seção 12): com "Lojas da região" ligado, as pagas
                // entram nele, primeiro e com "Patrocinado". Desligado, as pagas continuam aqui.
                return regiao && !blocoLojas ? (
                  <div key={bloco.chave} className="min-w-0 [&:empty]:hidden"><LojasEmDestaque regiao={regiao} titulo={textoDe(bloco.titulo, "Lojas em destaque", lugar)} /></div>
                ) : null;

              case "radar":
                return null;

              case "lojas_regiao":
                return null;

              case "recentes": {
                const tituloPadrao = !bloco.titulo || bloco.titulo === "Mais recentes em {lugar}";
                const textoVazio = bloco.texto === "Seja o primeiro: anunciar é rápido e você recebe as conversas no WhatsApp." ? null : bloco.texto;
                return (
                  <div key={bloco.chave} className="flex min-w-0 flex-col gap-3">
                    <section id="anuncios" aria-labelledby="titulo-recentes" className="flex scroll-mt-20 flex-col gap-2 md:gap-3">
                      <h2 id="titulo-recentes" className={tituloPadrao && !filtrando && !destaques.length ? "sr-only" : "text-base font-semibold text-beringela md:text-lg"}>
                        {filtrando
                          ? filtros.menorPreco ? "Menor preço primeiro" : "Anúncios com esses filtros"
                          : textoDe(bloco.titulo, "Mais recentes em {lugar}", lugar)}
                      </h2>
                      {falhaAnuncios ? (
                        <Vazio titulo="Não foi possível carregar os anúncios agora" texto="Confira sua internet e tente de novo.">
                          <Botao href={voltarHref} variante="secundario" tamanho="toque">Tentar de novo</Botao>
                        </Vazio>
                      ) : (
                      <GradeAnuncios
                        anuncios={normais}
                        prioridade={destaques.length ? 0 : 2}
                        acao={coracao}
                        medirEm="inicio"
                        voltarHref={voltarHref}
                        className="xl:grid-cols-4!"
                        vazio={
                          pagina > 1 ? (
                            <Vazio titulo="Não há mais anúncios nesta página">
                              <Botao href={linkPagina(1)} variante="secundario" tamanho="toque" larguraTotal>Voltar ao início da lista</Botao>
                            </Vazio>
                          ) : filtrando ? (
                            <Vazio className={estilos.vazio} titulo="Nada com esses filtros" texto="Tire um filtro para ver mais anúncios.">
                              <Botao href="/" variante="secundario" tamanho="toque" larguraTotal>Limpar filtros</Botao>
                            </Vazio>
                          ) : (
                            <Vazio
                              className={estilos.vazio}
                              titulo={semOfertas ? "Ainda não há anúncios por aqui" : "Nenhum outro anúncio por enquanto"}
                              texto={textoDe(textoVazio, chamadaRadar?.texto ?? "Veja as categorias ou crie o primeiro anúncio.", lugar)}
                            >
                              {cidade && regiao && (
                                <form action={escolherCidade}>
                                  <Botao type="submit" name="regiao" value={regiao.id} variante="secundario" tamanho="toque">Ver toda a região</Botao>
                                </form>
                              )}
                              {radarNoVazio && chamadaRadar
                                ? <RadarInicio {...chamadaRadar} noVazio />
                                : <Botao href="/categorias" variante="secundario" tamanho="toque" larguraTotal>Ver categorias</Botao>}
                            </Vazio>
                          )
                        }
                      />
                      )}
                      <div className="flex flex-wrap justify-center gap-3 empty:hidden">
                        {pagina > 1 && normais.length > 0 && <Botao href={linkPagina(pagina - 1)} variante="secundario">Anterior</Botao>}
                        {total > pagina * POR_VEZ && pagina < 9999 && (
                          <Botao href={linkPagina(pagina + 1)} variante="secundario">Ver mais anúncios</Botao>
                        )}
                      </div>
                    </section>
                    {!filtrando && <div className="[&:empty]:hidden"><VistosRecentemente voltarHref={voltarHref} regiaoId={regiao?.id} cidade={cidade} /></div>}
                  </div>
                );
              }

              default:
                return null;
            }
          })}

        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:col-start-2 lg:row-start-1">
          {lojas ? (
            <LojasDaRegiao dados={lojas} titulo={tituloLojas} />
          ) : (
            <Botao href="/lojas" variante="secundario" tamanho="toque" className="self-start">Ver todas as lojas</Botao>
          )}
        </div>

        <aside className={`${chamadaRadar && !radarNoVazio ? "flex" : "hidden lg:flex"} min-w-0 flex-col gap-3 lg:sticky lg:top-20 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-start`}>
          {chamadaRadar && !radarNoVazio && <RadarInicio {...chamadaRadar} />}
          <nav aria-labelledby="titulo-atalhos" className="hidden rounded-card border border-borda bg-cartao p-2 lg:block">
            <h2 id="titulo-atalhos" className="px-2 pt-1 pb-1 text-legenda font-semibold tracking-wide text-texto-suave uppercase">Para você</h2>
            <ul className="flex flex-col">
              <li><Link prefetch={false} href="/minha-conta/favoritos" className={estilos.itemLado}><Heart className="size-5 shrink-0 text-beringela" aria-hidden />Favoritos</Link></li>
              <li><a href="#vistos" className={estilos.itemLado}><Clock className="size-5 shrink-0 text-beringela" aria-hidden />Vistos há pouco</a></li>
              <li><Link prefetch={false} href="/minha-conta/anuncios" className={estilos.itemLado}><Tag className="size-5 shrink-0 text-beringela" aria-hidden />Meus anúncios</Link></li>
              <li><Link prefetch={false} href="/cidades" className={estilos.itemLado}><MapPin className="size-5 shrink-0 text-beringela" aria-hidden />Trocar cidade ou região</Link></li>
            </ul>
          </nav>
        </aside>

        <div className="lg:col-start-2"><RodapeInicio premiado={(premiado.conta ?? premiado.resumo)?.ligado} /></div>
      </main>
    </div>
  );
}
