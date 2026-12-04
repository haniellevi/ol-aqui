"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { House, Plus, Radar, Search, ShieldCheck, Store, UserRound, X, type LucideIcon } from "lucide-react";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import type { AnuncioDemo, CategoriaDemo, DadosDemo } from "@/components/demo/design/dados";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Chip } from "@/components/ui/chip";
import { IconeCategoria } from "@/components/ui/icone-categoria";
import { classesEntradaGrupo, classesGrupoCampo } from "@/components/ui/input";
import { cidadeUf, linkLoja, preco, quandoCard } from "@/lib/formato";
import { cn } from "@/lib/utils";

// Variante Tastemaker, "Uma pergunta só". Tudo sai de `dados`; nada é inventado aqui.
// Ideia: a pergunta é o centro. Escreveu, os anúncios que combinam aparecem na mesma tela.
// Não achou, o mesmo texto já vai para o pedido no Radar. A navegação muda de forma por tamanho:
// barra embaixo no celular, linha no topo no tablet, coluna lateral no computador.

const ICONE_DA_CATEGORIA: Record<string, string> = {
  veiculos: "car",
  imoveis: "house",
  agro: "tractor",
  eletrodomesticos: "refrigerator",
  moveis: "sofa",
  "celulares-e-telefonia": "smartphone",
  construcao: "hammer",
  servicos: "wrench",
  "tv-audio-e-foto": "tv",
  informatica: "laptop",
  "moda-e-beleza": "shirt",
  esporte: "bike",
  "animais-de-estimacao": "paw-print",
  infantil: "baby",
};

// Cenário vazio: uma escolha fixa e curta (não há anúncio para ranquear).
const ATALHOS_VAZIO = ["veiculos", "imoveis", "agro", "servicos"];

const ITENS: { rotulo: string; href: string; Icone: LucideIcon; ativo: boolean }[] = [
  { rotulo: "Início", href: "/", Icone: House, ativo: true },
  { rotulo: "Buscar", href: "/busca", Icone: Search, ativo: false },
  { rotulo: "Anunciar", href: "/anunciar", Icone: Plus, ativo: false },
  { rotulo: "Radar", href: "/radar", Icone: Radar, ativo: false },
  { rotulo: "Conta", href: "/minha-conta", Icone: UserRound, ativo: false },
];

// Minúsculas e sem acento, para "geladeira" achar "Geladeira" e "Moto" achar "Moto Peças".
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function TelaTastemaker({ dados }: { dados: DadosDemo }) {
  const { anuncios, lojas, pedidos, categorias, cidade, uf, lugar } = dados;
  const temAnuncios = anuncios.length > 0;
  const nomeDe = new Map(categorias.map((c) => [c.slug, c.nome]));
  const atalhos: CategoriaDemo[] = temAnuncios
    ? categorias.filter((c) => c.anuncios > 0).slice(0, 6)
    : ATALHOS_VAZIO.flatMap((slug) => categorias.filter((c) => c.slug === slug));

  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const [selecionadoId, setSelecionadoId] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);

  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  const pesquisando = termos.length > 0 || categoria !== null;
  const achados = anuncios.filter(
    (a) =>
      (!categoria || a.categoria === categoria) &&
      termos.every((t) => normalizar(`${a.titulo} ${nomeDe.get(a.categoria) ?? ""} ${a.cidade} ${a.vitrine_nome}`).includes(t)),
  );
  const recentes = [...anuncios].sort((a, b) => b.criado_em.localeCompare(a.criado_em)).slice(0, 6);
  const lista = pesquisando ? achados : recentes;
  const selecionado = anuncios.find((a) => a.id === selecionadoId) ?? null;
  const textoPedido = busca.trim() || nomeDe.get(categoria ?? "") || "";
  const semResultado = pesquisando && achados.length === 0;
  const mostrarPedido = semResultado || pedindo;

  function mudarBusca(valor: string) {
    setBusca(valor);
    setPedindo(false);
  }

  function mudarCategoria(slug: string) {
    setCategoria(categoria === slug ? null : slug);
    setPedindo(false);
  }

  return (
    <div className="min-h-screen bg-fundo text-texto">
      <header className="flex h-13 items-center justify-between gap-4 border-b border-borda bg-cartao px-4 md:h-14 md:justify-start md:gap-8 md:px-6 lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:h-auto lg:w-60 lg:flex-col lg:items-stretch lg:justify-start lg:gap-8 lg:border-r lg:border-b-0 lg:px-4 lg:py-6">
        <Link
          href="/"
          aria-label="Mercado da Região, início"
          className="flex shrink-0 items-center rounded-campo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro"
        >
          <Image src="/logo/mercado-da-regiao-marca.svg" alt="" width={159} height={32} priority />
        </Link>
        <Navegacao />
        <p className="text-legenda text-texto-suave md:hidden lg:block lg:px-2">
          {cidade} - {uf}
        </p>
      </header>

      <div className="lg:pl-60">
        <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 pt-5 pb-28 md:px-6 md:pt-8 md:pb-12 lg:px-8 lg:pt-10">
          <section aria-label="Pergunta" className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <h1 id="pergunta" className="text-vitrine font-bold text-beringela">
                O que você procura?
              </h1>
              <p className="max-w-xl text-base text-texto-suave">
                Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região.
              </p>
            </div>

            <form role="search" onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-2">
              <label htmlFor="pergunta-campo" className="sr-only">
                O que você procura?
              </label>
              <div className={cn(classesGrupoCampo, "h-acao pr-1")}>
                <Search className="size-5 shrink-0 text-beringela" aria-hidden />
                <input
                  id="pergunta-campo"
                  type="search"
                  value={busca}
                  onChange={(e) => mudarBusca(e.target.value)}
                  placeholder="Ex.: geladeira, moto, cimento"
                  enterKeyHint="search"
                  autoComplete="off"
                  maxLength={120}
                  className={classesEntradaGrupo}
                />
                {busca && (
                  <Botao variante="texto" tamanho="toque" type="button" onClick={() => mudarBusca("")}>
                    Limpar
                  </Botao>
                )}
              </div>
              <p className="text-base text-texto-suave">Digite e veja o que tem por perto. Se não tiver, peça no Radar.</p>
            </form>

            <div role="group" aria-label="Categorias" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
              {atalhos.map((c) => (
                <Chip
                  key={c.slug}
                  ativo={categoria === c.slug}
                  tamanho="toque"
                  onClick={() => mudarCategoria(c.slug)}
                  className="shrink-0 snap-start md:shrink"
                  icone={<IconeCategoria nome={ICONE_DA_CATEGORIA[c.slug]} />}
                >
                  {c.nome}
                  {c.anuncios > 0 && <span className="ml-1.5 tabular-nums text-texto-suave">{c.anuncios}</span>}
                </Chip>
              ))}
            </div>
          </section>

          <div className={cn("flex min-w-0 flex-col gap-8", temAnuncios && "lg:grid lg:grid-cols-3 lg:items-start lg:gap-8")}>
            {temAnuncios && (
              <aside
                aria-label="Detalhe do anúncio"
                className={cn(
                  selecionado ? "flex" : "hidden lg:flex",
                  "flex-col gap-3 rounded-card border border-borda bg-cartao p-4 shadow-1 lg:sticky lg:top-8 lg:col-start-3 lg:row-start-1",
                )}
              >
                <Detalhe anuncio={selecionado} aoFechar={() => setSelecionadoId(null)} />
              </aside>
            )}

            <div className={cn("flex min-w-0 flex-col gap-8", temAnuncios && "lg:col-span-2 lg:col-start-1 lg:row-start-1")}>
              <section aria-labelledby="resultado-titulo" className="flex flex-col gap-3">
                {(temAnuncios || pesquisando) && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="resultado-titulo" className="text-lg font-semibold text-beringela">
                      {!pesquisando
                        ? "Anúncios recentes por perto"
                        : achados.length === 0
                          ? `Nada igual a “${textoPedido}” por aqui`
                          : achados.length === 1
                            ? "1 anúncio que combina"
                            : `${achados.length} anúncios que combinam`}
                    </h2>
                    {pesquisando && achados.length > 0 && !pedindo && (
                      <Botao variante="secundario" tamanho="pequeno" type="button" onClick={() => setPedindo(true)}>
                        Não achou? Pedir no Radar
                      </Botao>
                    )}
                  </div>
                )}

                {lista.length > 0 && <Grade lista={lista} selecionadoId={selecionadoId} aoEscolher={setSelecionadoId} />}

                {!temAnuncios && !pesquisando && (
                  <section aria-labelledby="anunciar-titulo" className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-4 shadow-1">
                    <h3 id="anunciar-titulo" className="text-lg font-semibold text-beringela">
                      Tem algo para vender?
                    </h3>
                    <p className="text-base text-texto-suave">Anuncie e apareça para quem procura por aqui.</p>
                    <Botao variante="secundario" href="/anunciar" larguraTotal>
                      Anunciar
                    </Botao>
                  </section>
                )}

                {mostrarPedido && <PainelPedido key={textoPedido} textoInicial={textoPedido} cidade={cidade} uf={uf} />}
              </section>

              <section aria-labelledby="lojas-titulo" className="flex flex-col gap-3">
                <h2 id="lojas-titulo" className="text-lg font-semibold text-beringela">
                  Lojas da região
                </h2>
                <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
                  {lojas.map((l) => (
                    <li key={l.slug} className="w-64 shrink-0 snap-start md:w-auto">
                      <Link
                        href={linkLoja(l.slug)}
                        className="olaki-toque flex h-full flex-col gap-2 rounded-card border border-borda bg-cartao p-3 shadow-1 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro"
                      >
                        <span className="flex items-center gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-selecao text-beringela">
                            <Store className="size-5" aria-hidden />
                          </span>
                          <span className="flex min-w-0 flex-col">
                            <span className="text-base font-semibold text-texto [overflow-wrap:anywhere]">{l.nome}</span>
                            <span className="text-legenda text-texto-suave">{l.ramo}</span>
                          </span>
                        </span>
                        <span className="text-legenda text-texto-suave">
                          {l.cidade} - {l.uf}
                        </span>
                        <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-legenda text-texto-suave">
                          {l.patrocinada && <Badge variant="featured">Patrocinado</Badge>}
                          {l.verificada && (
                            <span className="flex items-center gap-1">
                              <ShieldCheck className="size-4 shrink-0 text-verde-escuro" aria-hidden />
                              Loja verificada
                            </span>
                          )}
                          <span className="tabular-nums">{l.anuncios} anúncios</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>

              {pedidos.length > 0 && (
                <section aria-labelledby="pedidos-titulo" className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-3">
                    <h2 id="pedidos-titulo" className="text-lg font-semibold text-beringela">
                      Pedidos no Radar
                    </h2>
                    <Botao variante="texto" href="/radar">
                      Ver todos
                    </Botao>
                  </div>
                  <ul className="divide-y divide-borda overflow-hidden rounded-card border border-borda bg-cartao shadow-1">
                    {pedidos.map((p) => (
                      <li key={p.id} className="flex flex-col gap-1 p-4">
                        <span className="text-base font-semibold text-texto">{p.titulo}</span>
                        <span className="text-base text-texto-suave">
                          {p.valor} · {p.cidade} - {p.uf}
                        </span>
                        <span className="text-legenda text-texto-suave tabular-nums">
                          há {p.haHoras} h · {p.propostas === 0 ? "sem proposta ainda" : `${p.propostas} propostas`}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>

          <footer className="flex flex-col gap-1 border-t border-borda pt-4 text-legenda text-texto-suave">
            <p>
              Mercado da Região · {lugar}
            </p>
            <p>Nomes, preços e números desta tela são de exemplo.</p>
          </footer>
        </main>
      </div>
    </div>
  );
}

function Navegacao() {
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-30 flex h-barra-nav border-t border-borda bg-cartao md:static md:ml-auto md:h-auto md:border-0 md:bg-transparent lg:ml-0 lg:w-full lg:flex-col lg:items-stretch"
    >
      <ul className="flex w-full md:w-auto md:gap-1 lg:w-full lg:flex-col lg:gap-1">
        {ITENS.map(({ rotulo, href, Icone, ativo }) => (
          <li key={rotulo} className="flex flex-1 md:flex-none">
            <Link
              href={href}
              aria-current={ativo ? "page" : undefined}
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-1 text-legenda text-texto-suave hover:bg-fundo hover:text-beringela transition-colors",
                "focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro",
                "md:h-auto md:w-auto md:flex-row md:gap-2 md:rounded-campo md:px-3 md:py-2 md:text-base",
                "lg:w-full lg:justify-start lg:rounded-campo lg:px-4 lg:py-3",
                ativo ? "bg-selecao font-bold text-beringela hover:bg-selecao" : "",
              )}
            >
              <Icone className="size-5 shrink-0" aria-hidden />
              <span>{rotulo}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Grade({
  lista,
  selecionadoId,
  aoEscolher,
}: {
  lista: AnuncioDemo[];
  selecionadoId: string | null;
  aoEscolher: (id: string) => void;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {lista.map((a) => {
        const marcado = a.id === selecionadoId;
        return (
          <li key={a.id} className={cn("relative flex rounded-card", marcado && "ring-2 ring-beringela")}>
            <div className="flex w-full flex-col [&>article]:flex-1">
              <CardAnuncio anuncio={a} semLink />
            </div>
            <button
              type="button"
              aria-pressed={marcado}
              aria-label={`Ver detalhes: ${a.titulo}`}
              onClick={() => aoEscolher(a.id)}
              className="absolute inset-0 rounded-card focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro"
            />
          </li>
        );
      })}
    </ul>
  );
}

function Detalhe({ anuncio, aoFechar }: { anuncio: AnuncioDemo | null; aoFechar: () => void }) {
  if (!anuncio) {
    return <p className="text-base text-texto-suave">Toque em um anúncio para ver os detalhes aqui, sem sair da lista.</p>;
  }
  return (
    <>
      <div className="relative aspect-4/3 overflow-hidden rounded-card bg-borda">
        {anuncio.capa ? (
          <Image
            src={anuncio.capa}
            alt={`Foto de ${anuncio.titulo}`}
            fill
            unoptimized
            sizes="(min-width: 1024px) 22rem, 100vw"
            className="object-cover"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-base text-texto-suave">Sem foto</span>
        )}
        {anuncio.destaque && (
          <Badge variant="featured" className="absolute top-2 left-2">
            Patrocinado
          </Badge>
        )}
      </div>
      <p className="text-3xl font-bold text-beringela tabular-nums">{preco(anuncio.preco_centavos)}</p>
      <h2 className="text-titulo font-semibold text-texto [overflow-wrap:anywhere]">{anuncio.titulo}</h2>
      <p className="text-base text-texto-suave">
        {cidadeUf(anuncio.cidade, anuncio.uf)} · {quandoCard(anuncio.criado_em)}
      </p>
      {anuncio.vitrine_tipo === "loja" && anuncio.vitrine_nome && (
        <p className="flex items-center gap-1 text-base text-texto">
          {anuncio.vitrine_selo && <ShieldCheck className="size-4 shrink-0 text-verde-escuro" aria-hidden />}
          <span>{anuncio.vitrine_nome}</span>
          {anuncio.vitrine_selo && <span className="text-legenda text-texto-suave">· Loja verificada</span>}
        </p>
      )}
      <Botao variante="secundario" type="button" larguraTotal onClick={aoFechar} className="lg:hidden">
        <X className="size-4" aria-hidden />
        Fechar
      </Botao>
    </>
  );
}

function PainelPedido({ textoInicial, cidade, uf }: { textoInicial: string; cidade: string; uf: string }) {
  const [enviado, setEnviado] = useState(false);
  return (
    <section aria-labelledby="radar-titulo" className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-4 shadow-1">
      <h3 id="radar-titulo" className="text-lg font-semibold text-beringela">
        Peça no Radar e receba ofertas
      </h3>
      <p className="text-base text-texto-suave">
        Pedido para {cidade} - {uf}. As lojas da região respondem com ofertas.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setEnviado(true);
        }}
        className="flex flex-col gap-3"
      >
        <Campo multilinha rows={3} name="pedido" rotulo="O que você procura" defaultValue={textoInicial} dica="Pode mudar o texto antes de enviar." />
        <Botao type="submit" tamanho="acao" larguraTotal>
          Pedir no Radar
        </Botao>
      </form>
      {enviado && (
        <p role="status" className="rounded-campo bg-sucesso-fundo p-3 text-base text-verde-escuro">
          Pedido de exemplo: nada foi enviado. Num pedido de verdade, as lojas da região receberiam o que você escreveu.
        </p>
      )}
    </section>
  );
}
