"use client";

import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { Search, ShieldCheck, Store, X } from "lucide-react";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import type { AnuncioDemo, DadosDemo, LojaDemo, PedidoDemo } from "@/components/demo/design/dados";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Chip } from "@/components/ui/chip";
import { IconeCategoria } from "@/components/ui/icone-categoria";
import { classesEntradaGrupo, classesGrupoCampo } from "@/components/ui/input";
import { cidadeUf, preco, quandoCard } from "@/lib/formato";
import styles from "./frontend-design.module.css";
import { ICONE_DA_CATEGORIA, acharAnuncios, atalhosDeCategoria, maisRecentes, semAcento } from "./logica";

// Tudo que muda com o que a pessoa escreve: a pergunta, os atalhos, o resultado, o pedido no Radar.
// Lojas e pedidos ficam ao lado no computador e embaixo no celular; o detalhe do anúncio também.

type Props = { dados: DadosDemo };

export function Pergunta({ dados }: Props) {
  const [busca, setBusca] = useState("");
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [radarAberto, setRadarAberto] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  const termo = busca.trim();
  const buscando = termo.length > 0;
  const chave = semAcento(termo);
  const achados = buscando ? acharAnuncios(dados, termo) : [];
  const anuncioEscolhido = dados.anuncios.find((a) => a.id === escolhido) ?? null;
  const atalhos = atalhosDeCategoria(dados);

  function mudarBusca(texto: string) {
    setBusca(texto);
    setEscolhido(null);
    setRadarAberto(false);
  }

  function escolher(id: string) {
    setEscolhido((atual) => (atual === id ? null : id));
  }

  const lojasEPedidos = (
    <>
      <Lojas lojas={dados.lojas} onVer={mudarBusca} />
      <Pedidos pedidos={dados.pedidos} />
    </>
  );

  const detalhe = anuncioEscolhido && <Detalhe anuncio={anuncioEscolhido} onFechar={() => setEscolhido(null)} />;

  return (
    <>
      <main className="flex min-w-0 flex-col">
        {/* A pergunta é a primeira coisa da tela: faixa cheia no celular, bloco com cantos no tablet e no computador. */}
        <section className={`${styles.toldo} bg-beringela px-4 pt-6 pb-9 text-cartao md:mx-6 md:mt-6 md:rounded-folha md:px-8 md:pt-8 md:pb-10 lg:mx-8`}>
          <div className="flex max-w-2xl flex-col gap-4">
            <Image src="/logo/mercado-da-regiao-logo-fundo-escuro.svg" alt="Mercado da Região" width={709} height={224} className="h-8 w-auto md:hidden" priority />
            <h1 className="text-vitrine font-bold text-cartao">O que você procura?</h1>
            <p className="text-base text-cartao">Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região.</p>
            <div role="search" className="flex flex-col gap-2">
              <div className={`${classesGrupoCampo} h-acao! bg-cartao`}>
                <label htmlFor="pergunta-busca" className="sr-only">O que você procura?</label>
                <input
                  ref={campo}
                  id="pergunta-busca"
                  type="search"
                  autoComplete="off"
                  enterKeyHint="search"
                  placeholder="Ex.: geladeira, moto, trator"
                  value={busca}
                  onChange={(e) => mudarBusca(e.target.value)}
                  className={classesEntradaGrupo}
                />
                <button
                  type="button"
                  aria-label="Buscar"
                  onClick={() => campo.current?.focus()}
                  className="m-0.5 grid size-11 shrink-0 place-items-center rounded-campo bg-selecao text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro"
                >
                  <Search className="size-5" aria-hidden />
                </button>
              </div>
              <p className="text-base text-cartao">Se não achar, o seu pedido vai para o Radar.</p>
            </div>
          </div>
        </section>

        <div className="flex flex-col gap-7 px-4 pt-8 pb-10 md:gap-8 md:px-6 lg:px-8">
          <div role="group" aria-label="Categorias" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
            {atalhos.map((c) => (
              <Chip
                key={c.slug}
                tamanho="toque"
                ativo={buscando && chave === semAcento(c.nome)}
                icone={<IconeCategoria nome={ICONE_DA_CATEGORIA[c.slug]} />}
                onClick={() => mudarBusca(c.nome)}
                className="shrink-0 snap-start"
              >
                {c.nome}
              </Chip>
            ))}
          </div>

          {detalhe && <div className="lg:hidden">{detalhe}</div>}

          {!buscando && dados.anuncios.length > 0 && (
            <Secao titulo="Chegaram agora na região">
              <Grade anuncios={maisRecentes(dados.anuncios, 6)} escolhido={escolhido} onEscolher={escolher} />
            </Secao>
          )}

          {buscando && achados.length > 0 && (
            <Secao titulo={`${achados.length === 1 ? "1 anúncio" : `${achados.length} anúncios`} para “${termo}”`}>
              <Grade anuncios={achados} escolhido={escolhido} onEscolher={escolher} />
              {radarAberto ? (
                <PedidoRadar key={chave} inicial={termo} />
              ) : (
                <Botao variante="texto" tamanho="toque" onClick={() => setRadarAberto(true)} className="self-start">
                  Não achou o que queria? Pedir no Radar
                </Botao>
              )}
            </Secao>
          )}

          {buscando && achados.length === 0 && (
            <Secao titulo={`Ainda não tem “${termo}” à venda aqui`}>
              <p className="-mt-1 text-base text-texto-suave">As lojas da região podem responder ao seu pedido.</p>
              <PedidoRadar key={chave} inicial={termo} />
            </Secao>
          )}

          <div className="flex flex-col gap-7 lg:hidden">{lojasEPedidos}</div>

          <footer className="text-legenda text-texto-suave">
            Mercado da Região · aqui a sua cidade aparece. Dados de exemplo para comparar desenhos.
          </footer>
        </div>
      </main>

      <aside className="sticky top-0 hidden h-screen min-w-0 flex-col gap-7 overflow-y-auto border-l border-borda bg-cartao p-6 lg:flex">
        {anuncioEscolhido ? <Detalhe anuncio={anuncioEscolhido} onFechar={() => setEscolhido(null)} /> : lojasEPedidos}
      </aside>
    </>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-beringela">{titulo}</h2>
      {children}
    </section>
  );
}

function Grade({ anuncios, escolhido, onEscolher }: { anuncios: AnuncioDemo[]; escolhido: string | null; onEscolher: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {anuncios.map((a, i) => (
        <li key={a.id} className="flex">
          <div className={`relative flex w-full flex-col rounded-card [&>article]:flex-1 ${escolhido === a.id ? "outline-2 outline-offset-2 outline-beringela" : ""}`}>
            <CardAnuncio anuncio={a} semLink prioridade={i < 2} />
            {/* O card inteiro abre o detalhe: botão por cima, sem link aninhado. */}
            <button
              type="button"
              aria-label={`Ver ${a.titulo}`}
              aria-pressed={escolhido === a.id}
              onClick={() => onEscolher(a.id)}
              className="absolute inset-0 rounded-card focus-visible:outline-3 focus-visible:outline-laranja-escuro"
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Detalhe({ anuncio, onFechar }: { anuncio: AnuncioDemo; onFechar: () => void }) {
  const quando = [quandoCard(anuncio.criado_em), cidadeUf(anuncio.cidade, anuncio.uf)].filter(Boolean).join(" · ");
  return (
    <article aria-label="Anúncio escolhido" className="flex flex-col gap-3 rounded-card bg-cartao p-3 shadow-1">
      <div className="relative aspect-4/3 overflow-hidden rounded-campo bg-selecao">
        {anuncio.capa && <Image src={anuncio.capa} alt={`Foto de ${anuncio.titulo}`} fill sizes="(min-width: 1024px) 22rem, 100vw" unoptimized className="object-cover" />}
        {anuncio.destaque && <Badge variant="featured" className="absolute top-2 left-2">Patrocinado</Badge>}
      </div>
      <h3 className="text-lg font-semibold leading-snug text-texto">{anuncio.titulo}</h3>
      <p className="text-3xl font-bold text-beringela tabular-nums">{preco(anuncio.preco_centavos)}</p>
      <p className="text-base text-texto-suave">{quando}</p>
      {anuncio.vitrine_tipo === "loja" ? (
        <p className="flex flex-wrap items-center gap-x-2 text-base text-texto">
          <Store className="size-4 text-beringela" aria-hidden />
          {anuncio.vitrine_nome}
          {anuncio.vitrine_selo && (
            <span className="flex items-center gap-1 text-legenda text-texto-suave">
              <ShieldCheck className="size-4 text-verde-escuro" aria-hidden />
              Loja verificada
            </span>
          )}
        </p>
      ) : (
        <p className="text-base text-texto-suave">Vendedor particular</p>
      )}
      <Botao variante="secundario" tamanho="toque" icone={<X />} onClick={onFechar} className="self-start">
        Fechar
      </Botao>
    </article>
  );
}

function Lojas({ lojas, onVer }: { lojas: LojaDemo[]; onVer: (busca: string) => void }) {
  if (lojas.length === 0) return null;
  return (
    <section aria-labelledby="lojas-titulo" className="flex flex-col gap-3">
      <h2 id="lojas-titulo" className="text-lg font-semibold text-beringela">Lojas da região</h2>
      <ul className="divide-y divide-borda overflow-hidden rounded-card bg-cartao shadow-1">
        {lojas.map((l) => (
          <li key={l.slug} className="flex flex-col gap-1 p-3">
            <span className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-selecao text-beringela">
                <Store className="size-5" aria-hidden />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex flex-wrap items-center gap-2 text-base font-semibold text-texto">
                  {l.nome}
                  {l.patrocinada && <Badge variant="featured">Patrocinado</Badge>}
                </span>
                <span className="text-legenda text-texto-suave">{l.ramo} · {cidadeUf(l.cidade, l.uf)}</span>
                <span className="flex flex-wrap items-center gap-1 text-legenda text-texto-suave tabular-nums">
                  {l.verificada && (
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="size-4 text-verde-escuro" aria-hidden />
                      Loja verificada ·
                    </span>
                  )}
                  {l.anuncios} anúncios
                </span>
              </span>
            </span>
            <Botao variante="texto" tamanho="toque" onClick={() => onVer(l.nome)} className="self-start">
              Ver anúncios
            </Botao>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Pedidos({ pedidos }: { pedidos: PedidoDemo[] }) {
  if (pedidos.length === 0) return null;
  return (
    <section aria-labelledby="pedidos-titulo" className="flex flex-col gap-3">
      <h2 id="pedidos-titulo" className="text-lg font-semibold text-beringela">Pedidos no Radar</h2>
      <ul className="flex flex-col gap-2">
        {pedidos.map((p) => (
          <li key={p.id} className="flex flex-col gap-1 rounded-card border border-borda bg-cartao p-3">
            <span className="text-base font-semibold text-texto">{p.titulo}</span>
            <span className="text-base text-texto-suave">{p.valor} · {cidadeUf(p.cidade, p.uf)}</span>
            <span className="text-legenda text-texto-suave tabular-nums">
              há {p.haHoras} h · {p.propostas === 0 ? "sem proposta ainda" : `${p.propostas} propostas`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

// O pedido no Radar nasce do que a pessoa já escreveu: o texto vem preenchido, ela só confere e envia.
// Nada sai daqui de verdade: o envio é só exemplo.
function PedidoRadar({ inicial }: { inicial: string }) {
  const [texto, setTexto] = useState(inicial);
  const [tentou, setTentou] = useState(false);
  const [enviado, setEnviado] = useState(false);
  const vazio = texto.trim() === "";

  if (enviado) {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-card bg-sucesso-fundo p-4">
        <p className="text-lg font-semibold text-verde-escuro">Exemplo: nada foi enviado.</p>
        <p className="text-base text-texto">Num pedido de verdade, as lojas da região passam a ver o que você procura.</p>
        <Botao variante="secundario" tamanho="toque" onClick={() => setEnviado(false)}>
          Editar o pedido
        </Botao>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTentou(true);
        if (!vazio) setEnviado(true);
      }}
      className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-4"
    >
      <h3 className="text-lg font-semibold text-beringela">Seu pedido no Radar</h3>
      <p className="text-base text-texto-suave">As lojas da região podem responder com ofertas.</p>
      <Campo
        rotulo="O que você procura"
        name="pedido"
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        erro={tentou && vazio ? "Escreva o que você procura." : null}
        dica="Pedido para Corrente - PI. Você pode mudar o texto."
      />
      <Botao type="submit" tamanho="acao" larguraTotal>
        Pedir no Radar
      </Botao>
    </form>
  );
}
