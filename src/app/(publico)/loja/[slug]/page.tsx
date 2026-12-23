import { CampoBusca } from "@/components/busca/campo-busca";
import { buscarProdutosVitrine } from "@/lib/dados/busca-vitrine";
import { StoreDetails, StoreInfoLink } from "@/components/ui/store-details";
import { formatarNome } from "@/lib/formatar-nome";
import { Voltar } from "@/components/ui/voltar";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { MessageCircle, Pencil, Plus } from "lucide-react";
import { anunciosPorPaginaVitrine, anunciosVitrine, vitrineNovaAtiva, vitrinePublica } from "@/lib/dados/vitrine-completa";
import { favoritosEntre } from "@/lib/dados/favoritos";
import { GradeAnuncios } from "@/components/anuncio/grade-anuncios";
import { iniciosDasGrades } from "@/lib/metricas/aparicoes";
import type { CardAnuncioProps } from "@/components/anuncio/card-anuncio";
import { Vazio } from "@/components/ui/vazio";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";
import { AvatarVitrine } from "@/components/vitrine/avatar-vitrine";
import { BannerLoja } from "@/components/vitrine/banner-loja";
import { CopiarLinkLoja } from "@/components/vitrine/copiar-link-loja";
import { InformacoesLoja } from "@/components/vitrine/informacoes-loja";
import { BarraLoja } from "@/components/vitrine/barra-loja";
import { MedirLoja } from "./medir-loja";
import { CoracaoCard } from "@/components/anuncio/coracao-card";
import { coordenadasValidas } from "@/components/vitrine/mapa-loja";
import { SeloLoja } from "@/components/vitrine/selos";
import { desde } from "@/components/vitrine/util";
import { linkComoChegar, situacaoAgora } from "@/components/vitrine/regras";
import { inteiro, linkLoja, urlAbsoluta } from "@/lib/formato";
import { LINK_MINHA_LOJA } from "@/lib/rotas";
import type { AnuncioVitrine, OrdemVitrine, VitrinePublica } from "@/lib/tipos-vitrine";
import { Alert } from "@/components/ui/alert";
import { ehTelefoneGuardado } from "@/lib/telefone";

// T10 · Vitrine da loja: mercadodaregiao.com.br/loja/<slug>. "Site grátis" que a loja divulga no Instagram.
// Ordem da página: topo (banner, logo, nome, selo, WhatsApp) → destaques da loja (produtos fixados
// no topo) → seções próprias (se o plano deixar) → grupos automáticos pelas categorias do site
// (os mais novos; ou "Menor preço" pelo endereço ?ordem=menor_preco, funciona sem JavaScript)
// → "Ver mais produtos" (?pagina=2...) → informações da loja.
// O que o plano mostra (foto, seções, fixados) já vem decidido pelo banco.

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ ordem?: string | string[]; pagina?: string | string[]; q?: string | string[]; nova?: string | string[] }> };
export const dynamic = "force-dynamic";
const grade = "lg:grid-cols-3! xl:grid-cols-3!";

function lerOrdem(v: string | string[] | undefined): OrdemVitrine {
  return (Array.isArray(v) ? v[0] : v) === "menor_preco" ? "menor_preco" : "recentes";
}

function lerPagina(v: string | string[] | undefined): number {
  const n = Number(Array.isArray(v) ? v[0] : v);
  return Number.isInteger(n) && n > 1 && n <= 1000 ? n : 1;
}

/** Endereço da vitrine com ordem e página (página 1 e ordem padrão ficam de fora). previa = ?nova=1 do dono. */
function linkPagina(base: string, ordem: OrdemVitrine, pagina: number, previa = false, busca = "") {
  const q = new URLSearchParams();
  if (busca) q.set("q", busca);
  if (previa) q.set("nova", "1");
  if (ordem === "menor_preco") q.set("ordem", ordem);
  if (pagina > 1) q.set("pagina", String(pagina));
  const t = q.toString();
  return t ? `${base}?${t}` : base;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const v = await vitrinePublica(slug).catch(() => undefined);
  if (v === undefined) return { title: "Loja temporariamente indisponível", robots: { index: false } };
  if (!v) return { title: "Loja não encontrada", robots: { index: false } };
  if (v.status !== "ativa") return { title: "Prévia da vitrine", robots: { index: false, follow: false } };
  const descricao =
    (v.sobre ?? "").replace(/\s+/g, " ").trim().slice(0, 155) ||
    `Conheça ${formatarNome(v.nome)} em ${v.cidade} e veja os anúncios da loja no Mercado da Região.`;
  // Foto da fachada: 1500x500 (cortar-banner.ts). Banner modelo: imagem gerada 1200x630, com a cor
  // no endereço para a mudança de cor chegar logo no WhatsApp/Facebook (a imagem fica em cache).
  const foto = v.banner_tipo === "foto" && v.banner_url ? v.banner_url : null;
  const imagem = foto ?? `${linkLoja(v.slug)}/imagem?v=${encodeURIComponent(`${v.banner_cor}-${v.banner_modelo}-${v.nome}`.slice(0, 120))}`;
  const tamanho = foto ? { width: 1500, height: 500 } : { width: 1200, height: 630 };
  return {
    title: `${formatarNome(v.nome)} · ${v.cidade}`,
    description: descricao,
    alternates: { canonical: linkLoja(v.slug) },
    robots: v.status === "ativa" ? undefined : { index: false },
    openGraph: {
      type: "website",
      title: formatarNome(v.nome),
      description: descricao,
      url: linkLoja(v.slug),
      siteName: "Mercado da Região",
      locale: "pt_BR",
      images: [{ url: imagem, ...tamanho, alt: `Vitrine de ${formatarNome(v.nome)} no Mercado da Região` }],
    },
    twitter: { card: "summary_large_image", title: formatarNome(v.nome), description: descricao, images: [imagem] },
  };
}

function paraCard(a: AnuncioVitrine, v: VitrinePublica): CardAnuncioProps["anuncio"] {
  return {
    id: a.id,
    slug: a.slug,
    titulo: formatarNome(a.titulo),
    preco_centavos: a.preco_centavos,
    aceita_troca: a.aceita_troca,
    cidade: a.cidade,
    capa: a.capa,
    criado_em: a.criado_em,
    destaque: a.destaque,
    vitrine_nome: formatarNome(v.nome),
    vitrine_selo: v.selo,
    vitrine_tipo: "loja",
    preco_antes_centavos: a.preco_antes_centavos ?? null,
    uf: a.uf ?? null,
  };
}

/** Grupos automáticos pela categoria-mãe do site, na ordem das categorias. */
function agrupar(anuncios: AnuncioVitrine[]) {
  const grupos = new Map<string, { nome: string; ordem: number; itens: AnuncioVitrine[] }>();
  for (const a of anuncios) {
    const nome = a.categoria_pai_nome ?? a.categoria_nome ?? "Outros";
    const g = grupos.get(nome) ?? { nome, ordem: Math.floor((a.grupo_ordem ?? 999999) / 1000), itens: [] };
    g.ordem = Math.min(g.ordem, Math.floor((a.grupo_ordem ?? 999999) / 1000));
    g.itens.push(a);
    grupos.set(nome, g);
  }
  return [...grupos.values()].sort((x, y) => x.ordem - y.ordem || x.nome.localeCompare(y.nome, "pt-BR"));
}

export default async function PaginaLoja({ params, searchParams }: Props) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const v = await vitrinePublica(slug).catch(() => undefined);
  const ordem = lerOrdem(sp.ordem);
  const pagina = lerPagina(sp.pagina);
  const termo = typeof sp.q === "string" ? sp.q.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (v === undefined) {
    return (
      <main data-comprador className="mx-auto flex w-full max-w-xl flex-col gap-2 px-3 py-2 md:px-4">
        <Voltar />
        <h1 className="text-titulo font-semibold text-balance">Não conseguimos carregar a loja</h1>
        <p className="text-texto-suave">Tente novamente em instantes.</p>
        <a href={linkPagina(linkLoja(slug), ordem, pagina, false, termo)} className={classesBotao("secundario", true, "", "toque")}>
          Tentar novamente
        </a>
      </main>
    );
  }
  if (!v) notFound();
  const temBusca = v.total_anuncios >= 8;
  const busca = temBusca ? termo : "";
  // A vitrine já conta todos os anúncios ativos, inclusive os das seções da loja.
  const lojaVazia = v.total_anuncios === 0;
  const previa = v.e_dono && (Array.isArray(sp.nova) ? sp.nova[0] : sp.nova) === "1";
  const [produtos, nova] = await Promise.all([
    lojaVazia ? [[], 0] as const : Promise.all([
      busca ? buscarProdutosVitrine(v.id, busca, ordem, pagina) : anunciosVitrine(v.id, ordem, pagina),
      anunciosPorPaginaVitrine(v.microrregiao_id),
    ]).catch(() => null),
    previa || (v.status === "ativa" && vitrineNovaAtiva(v.microrregiao_id)),
  ]);
  const [todos, porPagina] = produtos ?? [[], 0];
  // na_pagina = false: o produto veio só porque está numa seção (fora desta página)
  const anuncios = todos.filter((a) => a.na_pagina);
  const agora = new Date();
  const situacao = situacaoAgora(v.horarios, agora);
  const numero = (v.whatsapp ?? "").replace(/\D/g, "");
  const whatsapp = v.status === "ativa" && ehTelefoneGuardado(numero)
    ? `https://wa.me/${numero}?text=${encodeURIComponent(`Olá! Vi sua loja no Mercado da Região: ${urlAbsoluta(linkLoja(v.slug))}`)}`
    : null;

  const porId = new Map(todos.map((a) => [a.id, a]));
  const primeira = pagina === 1 && !busca;
  // Produtos fixados: bloco próprio no topo da loja (só na 1ª página e na ordem "Mais novos")
  const fixados = primeira && ordem === "recentes" ? anuncios.filter((a) => a.fixado != null) : [];
  const secoes = (primeira && ordem === "recentes" ? v.secoes : [])
    .map((s) => {
      const itens = s.anuncios.map((id) => porId.get(id)).filter((a): a is AnuncioVitrine => !!a);
      return { ...s, itens };
    })
    .filter((s) => s.itens.length > 0);
  const grupos = agrupar(fixados.length > 0 ? anuncios.filter((a) => a.fixado == null) : anuncios);
  // Aparições: a posição segue a ordem na tela e não recomeça em cada grade (fixados, seções, grupos).
  const iniciosMedicao = iniciosDasGrades([fixados.length, ...secoes.map((s) => s.itens.length), ...grupos.map((g) => g.itens.length)]);
  const inicio = (pagina - 1) * porPagina;
  const temMais = busca ? anuncios.length >= porPagina : inicio + anuncios.length < v.total_anuncios;
  const desdeTexto = desde(v.criado_em, true);
  const base = linkLoja(v.slug);

  const { userId } = nova && v.status === "ativa" && todos.length > 0 ? await auth() : { userId: null };
  // Todos os produtos mostrados (inclusive os de seções fora desta página).
  const favoritos = nova && v.status === "ativa" && userId ? await favoritosEntre(todos.map((a) => a.id), userId) : new Set<string>();
  const voltarHref = linkPagina(base, ordem, pagina, previa, busca);
  const entrarHref = `/entrar?redirect_url=${encodeURIComponent(voltarHref)}`;
  const acao = nova && v.status === "ativa"
    ? (a: CardAnuncioProps["anuncio"]) => (
        <CoracaoCard anuncioId={a.id} titulo={formatarNome(a.titulo)} inicial={favoritos ? favoritos.has(a.id) : null} logado={!!userId} entrarHref={entrarHref} />
      )
    : undefined;
  const pino = coordenadasValidas(v.lat, v.lng);
  const mapaHref = !nova || v.status !== "ativa" ? null : pino ? "#mapa-loja" : linkComoChegar({ lat: v.lat, lng: v.lng, endereco: v.endereco, cidade: v.cidade });
  const capaComLogo = v.banner_tipo === "foto" && !!v.banner_url && v.banner_aki_posicao != null && !!v.logo_url;
  const temBarra = !!whatsapp || !!mapaHref;
  const informacoes = v.status === "ativa" ? v : {
    ...v, instagram: null, endereco: null, lat: null, lng: null, site_url: null, telefone_publico: null,
  };
  // Abas fixas: um atalho para cada bloco da página, na ordem em que aparecem.
  const abas = !nova || !produtos || anuncios.length === 0 ? [] : [
    ...(fixados.length > 0 ? [{ href: "#destaques-loja", nome: "Destaques" }] : []),
    ...secoes.map((s) => ({ href: `#secao-${s.id}`, nome: s.nome })),
    ...(ordem === "menor_preco" ? [] : grupos.map((g, i) => ({ href: `#grupo-${i}`, nome: g.nome }))),
  ];

  return (
    <main data-vitrine-loja data-comprador className={`mx-auto flex w-full max-w-6xl flex-col pb-2 md:px-4 md:pt-3 md:pb-8 ${temBarra ? "max-md:@2xs/comprador:pb-reserva-nav" : ""}`}>
      {v.status !== "ativa" && (
        <Alert variant="warning" role="status" className="mx-3 w-auto md:mx-0">
          Prévia da vitrine fora do ar ({v.status === "suspensa" ? "suspensa" : v.status === "montagem" ? "em montagem" : "plano vencido"}). Visível apenas para o responsável e a equipe Mercado da Região.
        </Alert>
      )}
      <header className="overflow-hidden bg-cartao md:rounded-card">
        <BannerLoja tipo={v.banner_tipo} url={v.banner_url} modelo={v.banner_modelo} cor={v.banner_cor} nome={formatarNome(v.nome)} logo={v.logo_url} posicaoAki={v.banner_aki_posicao ?? null} modeloCompacto compacto mostrarLogoModelo={capaComLogo} prioridade />
        <div className="flex min-w-0 items-center gap-2 px-3 py-1 md:px-4 @max-2xs/comprador:flex-wrap">
          {lojaVazia && <Voltar compacto />}
          {!capaComLogo && <AvatarVitrine nome={v.nome} logo={v.logo_url} tamanho="md" />}
          <div className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere] @max-2xs/comprador:basis-full">
            <h1 className="line-clamp-2 text-titulo leading-tight font-semibold text-beringela">{formatarNome(v.nome)}</h1>
            <p className="flex flex-wrap items-center gap-x-2 text-legenda text-texto-suave md:text-sm">
              <span>{v.cidade}</span>
              {situacao && <span className={situacao.aberto ? "text-verde-escuro" : "text-perigo"} suppressHydrationWarning>{situacao.aberto ? "Aberto agora" : "Fechado agora"}</span>}
              {v.selo && <SeloLoja />}
            </p>
          </div>
          {whatsapp && <a href={whatsapp} data-medir="whatsapp" target="_blank" rel="noopener noreferrer" aria-label="Chamar a loja no WhatsApp (abre em nova aba)" className={classesBotao("whatsapp", false, "hidden shrink-0 md:inline-flex", "acao")}><MessageCircle className="size-5" aria-hidden />Chamar no WhatsApp</a>}
        </div>
      </header>

      {!lojaVazia && (
        <nav aria-label={nova ? "Categorias desta loja" : "Nesta loja"} className={`olaki-material sticky top-0 z-20 min-w-0 @max-2xs/comprador:static max-md:@2xs/comprador:top-13 md:top-14 md:rounded-card ${temBusca ? "" : "md:max-lg:static"}`}>
          <ul className="flex gap-2 overflow-x-auto px-3 py-1 md:px-0">
            <li className="flex shrink-0"><Voltar compacto /></li>
            <li className="flex shrink-0"><StoreInfoLink /></li>
            {v.total_anuncios > 1 && <>
              <li className="flex shrink-0">
                <Chip href={`${linkPagina(base, "recentes", 1, previa, busca)}#produtos-loja`} tamanho="toque" ativo={ordem === "recentes"} replace>
                  Vitrine
                </Chip>
              </li>
              <li className="flex shrink-0">
                <Chip href={`${linkPagina(base, "menor_preco", 1, previa, busca)}#produtos-loja`} tamanho="toque" ativo={ordem === "menor_preco"} replace>
                  Menor preço
                </Chip>
              </li>
            </>}
            {!nova && <li className="flex shrink-0"><Chip href="#produtos-loja" tamanho="toque">Ver anúncios ({inteiro(v.total_anuncios)})</Chip></li>}
            {abas.map((a) => <li key={a.href} className="flex max-w-full shrink-0"><Chip href={a.href} tamanho="toque">{a.nome}</Chip></li>)}
            <li className="flex shrink-0"><Chip href="/busca" tamanho="toque">Ver região</Chip></li>
          </ul>
        </nav>
      )}

      <div className="flex min-w-0 flex-col gap-2 px-3 pt-2 md:gap-4 md:px-0 lg:grid lg:grid-cols-[1fr_20rem] lg:items-start">
        <div id="produtos-loja" className="flex min-w-0 scroll-mt-28 flex-col gap-2 md:gap-3">
          {temBusca && (
            <div className="flex min-w-0 flex-col gap-2 @2xs/comprador:flex-row [&>form]:min-w-0 [&>form]:flex-1">
              <CampoBusca caminho={base} valor={busca} rotulo="Buscar nesta loja" manter={{ ordem }} camposOcultos={previa ? { nova: "1" } : {}} />
              {busca && anuncios.length > 0 && (
                <Botao href={linkPagina(base, ordem, 1, previa)} variante="texto" tamanho="toque" className="px-2" aria-label="Limpar busca e ver todos os produtos">
                  Limpar
                </Botao>
              )}
            </div>
          )}
          <h2 className="sr-only">{inteiro(v.total_anuncios)} anúncios nesta vitrine</h2>
          {!produtos ? (
            <Vazio className="gap-2 p-3" titulo="Não conseguimos carregar os anúncios" texto="As informações da loja continuam disponíveis.">
              <a href={voltarHref} className={classesBotao("secundario", true, "", "toque")}>Tentar novamente</a>
            </Vazio>
          ) : busca && anuncios.length === 0 ? (
            <Vazio className="gap-2 p-3" titulo="Nenhum produto encontrado" texto="Tente outro nome ou volte à vitrine completa.">
              <Botao href={linkPagina(base, ordem, 1, previa)} variante="secundario">Ver todos os produtos</Botao>
            </Vazio>
          ) : anuncios.length === 0 && pagina > 1 ? (
            <Vazio className="gap-2 p-3" titulo="Não tem mais produtos aqui." texto="Volte para o começo da loja.">
              <Botao href={linkPagina(base, ordem, 1, previa)} variante="secundario" tamanho="toque" larguraTotal>
                Ver o começo da loja
              </Botao>
            </Vazio>
          ) : anuncios.length === 0 ? (
            v.e_dono && v.status === "ativa" ? (
              // O dono vê o caminho para pôr o primeiro produto (o mesmo do "Anunciar" no cabeçalho do site).
              // Loja suspensa não ganha o botão: /anunciar só diria que a conta está suspensa.
              <Vazio className="gap-2 p-3 [&_[data-slot=empty-icon]]:hidden" titulo="Sua loja ainda não tem anúncio no ar." texto="Seus produtos aparecem aqui e na busca da região.">
                <Botao href="/anunciar" variante="secundario" tamanho="toque" larguraTotal icone={<Plus />}>
                  Adicionar produto
                </Botao>
                {lojaVazia && <Botao href="/busca" variante="texto" tamanho="toque">Ver região</Botao>}
              </Vazio>
            ) : (
              <Vazio className="gap-2 p-3 [&_[data-slot=empty-icon]]:hidden" titulo="Esta loja ainda não tem anúncio no ar.">
                <Botao href="/busca" variante="secundario" tamanho="toque" larguraTotal>
                  Ver anúncios da região
                </Botao>
              </Vazio>
            )
          ) : (
            <>
              {fixados.length > 0 && (
                <section aria-labelledby="destaques-loja" className="flex flex-col gap-1 md:gap-2">
                  <h2 id="destaques-loja" className="scroll-mt-32 text-lg font-semibold [overflow-wrap:anywhere]">
                    Destaques da loja
                  </h2>
                  <GradeAnuncios voltarHref={voltarHref} mostrarVendedor={false} medirEm="loja" className={grade} anuncios={fixados.map((a) => paraCard(a, v))} prioridade={2} acao={acao} />
                </section>
              )}
              {secoes.map((s, i) => (
                <section key={s.id} aria-labelledby={`secao-${s.id}`} className="flex flex-col gap-1 md:gap-2">
                  <h2 id={`secao-${s.id}`} className="scroll-mt-32 text-lg font-semibold [overflow-wrap:anywhere]">
                    {s.nome}
                  </h2>
                  <GradeAnuncios voltarHref={voltarHref} mostrarVendedor={false} medirEm="loja" medirDesde={iniciosMedicao[1 + i]} className={grade} anuncios={s.itens.map((a) => paraCard(a, v))} prioridade={i === 0 && fixados.length === 0 ? 2 : 0} acao={acao} />
                </section>
              ))}
              {ordem === "menor_preco" ? (
                <section aria-labelledby="ordem-preco">
                  <h2 id="ordem-preco" className="sr-only">Do menor para o maior preço</h2>
                  <GradeAnuncios voltarHref={voltarHref} mostrarVendedor={false} medirEm="loja" className={grade} anuncios={anuncios.map((a) => paraCard(a, v))} acao={acao} />
                </section>
              ) : grupos.map((g, i) => (
                <section key={g.nome} aria-labelledby={`grupo-${i}`} className="flex flex-col gap-1 md:gap-2">
                  <h2 id={`grupo-${i}`} className="scroll-mt-32 text-lg font-semibold [overflow-wrap:anywhere]">
                    {g.nome} <span className="text-base font-normal text-texto-suave">({inteiro(g.itens.length)})</span>
                  </h2>
                  <GradeAnuncios voltarHref={voltarHref} mostrarVendedor={false} medirEm="loja" medirDesde={iniciosMedicao[1 + secoes.length + i]} className={grade} anuncios={g.itens.map((a) => paraCard(a, v))} prioridade={i === 0 && secoes.length === 0 && fixados.length === 0 ? 2 : 0} acao={acao} />
                </section>
              ))}
              {(temMais || pagina > 1) && (
                <nav aria-label="Páginas de produtos" className="flex flex-col gap-3">
                  <p className="text-base text-texto-suave tabular-nums">
                    {busca ? `Resultados ${inteiro(inicio + 1)} a ${inteiro(inicio + anuncios.length)}` : `Produtos ${inteiro(inicio + 1)} a ${inteiro(inicio + anuncios.length)} de ${inteiro(v.total_anuncios)}.`}
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    {temMais && (
                      <Botao href={linkPagina(base, ordem, pagina + 1, previa, busca)} variante="secundario" tamanho="toque" larguraTotal className="sm:w-auto">
                        Ver mais produtos
                      </Botao>
                    )}
                    {pagina > 1 && (
                      <Botao href={linkPagina(base, ordem, pagina - 1, previa, busca)} variante="secundario" tamanho="toque" larguraTotal className="sm:w-auto">
                        Página anterior
                      </Botao>
                    )}
                  </div>
                </nav>
              )}
            </>
          )}
        </div>

        <aside className="min-w-0">
          <StoreDetails>
            <div className="flex min-w-0 flex-col gap-2 pb-2 [overflow-wrap:anywhere]">
              <h2 className="text-lg font-semibold [overflow-wrap:anywhere]">{formatarNome(v.nome)}</h2>
              <p className="text-sm [overflow-wrap:anywhere] text-texto-suave">{[v.categoria_loja, v.bairro, desdeTexto].filter(Boolean).join(" · ")}</p>
              {!whatsapp && <p className="text-sm text-texto-suave">Contato por WhatsApp indisponível nesta vitrine.</p>}
              {v.status === "ativa" && <CopiarLinkLoja url={urlAbsoluta(linkLoja(v.slug))} tamanho="toque" />}
              {v.e_dono && <Botao href={LINK_MINHA_LOJA} variante="secundario" tamanho="toque" icone={<Pencil />}>Editar minha vitrine</Botao>}
              <InformacoesLoja v={informacoes} agora={agora} mapa={nova} />
            </div>
          </StoreDetails>
        </aside>
      </div>
      {temBarra && <BarraLoja whatsappHref={whatsapp} mapaHref={mapaHref} />}
      {nova && v.status === "ativa" && !v.e_dono && <MedirLoja vitrineId={v.id} />}
    </main>
  );
}
