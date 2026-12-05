"use client";

import { useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import type { DadosDemo } from "@/components/demo/design/dados";
import { BarraInferior } from "@/components/ui/barra-inferior";
import { Chip } from "@/components/ui/chip";
import { IconeCategoria } from "@/components/ui/icone-categoria";
import { classesEntradaGrupo, classesGrupoCampo } from "@/components/ui/input";
import { formatarNome } from "@/lib/formatar-nome";
import { BlocoLojas, BlocoPedidos, BlocoRadar, CabecalhoPro, DetalheAnuncio } from "./partes";

// Tela inteira da variante Pro Max: a pergunta no centro, atalhos de categoria, resultado na mesma tela,
// pedido no Radar quando não acha. Toda a busca é local (filtra dados.anuncios), sem servidor.

// Categorias do cenário vazio: uma escolha fixa e curta (o site hoje não tem anúncio nenhum).
const FIXAS_VAZIO = ["veiculos", "imoveis", "eletrodomesticos", "moveis", "agro"];

// Ícone de cada categoria pelo nome que o ícone-categoria já conhece (ver icone-categoria.tsx).
const ICONE_CATEGORIA: Record<string, string> = {
  veiculos: "car",
  imoveis: "house",
  agro: "tractor",
  "celulares-e-telefonia": "smartphone",
  eletrodomesticos: "refrigerator",
  moveis: "sofa",
  construcao: "hammer",
  servicos: "hand-helping",
  "tv-audio-e-foto": "tv",
  informatica: "laptop",
  "moda-e-beleza": "shirt",
  esporte: "dumbbell",
  "animais-de-estimacao": "paw-print",
  infantil: "baby",
};

// Busca sem acento e sem maiúscula. Cada palavra digitada precisa aparecer (em qualquer ordem).
function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function PerguntaProMax({ dados }: { dados: DadosDemo }) {
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const [escolhidoId, setEscolhidoId] = useState<string | null>(null);
  const [avisoZap, setAvisoZap] = useState(false);
  const [pedidoEditado, setPedidoEditado] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);

  const cheio = dados.cenario === "cheio";
  const nomeDe = new Map(dados.categorias.map((c) => [c.slug, c.nome]));
  const atalhos = cheio
    ? dados.categorias.filter((c) => c.anuncios > 0).slice(0, 6)
    : FIXAS_VAZIO.flatMap((slug) => dados.categorias.filter((c) => c.slug === slug));

  const termo = normalizar(texto);
  const palavras = termo ? termo.split(/\s+/) : [];
  const porAmostra = palavras.length === 0 && categoria === null;
  const resultados = porAmostra
    ? dados.anuncios.slice(0, 6) // sem nada digitado: o que chegou por último
    : dados.anuncios.filter((a) => {
        if (categoria && a.categoria !== categoria) return false;
        const alvo = normalizar(`${a.titulo} ${nomeDe.get(a.categoria) ?? ""} ${a.cidade}`);
        return palavras.every((p) => alvo.includes(p));
      });

  const nomeCategoria = categoria ? nomeDe.get(categoria) : undefined;
  const emFoco = resultados.find((a) => a.id === escolhidoId);
  const detalhe = emFoco ?? resultados[0];
  const valorPedido = pedidoEditado ?? (texto.trim() || nomeCategoria || "");

  function mudarTexto(valor: string) {
    setTexto(valor);
    setPedidoEditado(null);
    setEnviado(false);
    setEscolhidoId(null);
    setAvisoZap(false);
  }

  function mudarCategoria(slug: string | null) {
    setCategoria(slug);
    setPedidoEditado(null);
    setEnviado(false);
    setEscolhidoId(null);
    setAvisoZap(false);
  }

  function escolher(id: string) {
    setEscolhidoId(id);
    setAvisoZap(false);
  }

  function enviarPedido(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (valorPedido.trim()) setEnviado(true);
  }

  function pedirOutra() {
    setEnviado(false);
    setPedidoEditado(null);
    mudarTexto("");
    setCategoria(null);
  }

  const tituloResultados = porAmostra
    ? resultados.length > 0
      ? "Recém-chegados por perto"
      : "Ainda não tem anúncio por aqui"
    : `${resultados.length} ${resultados.length === 1 ? "resultado" : "resultados"}${
        termo ? ` para “${texto.trim()}”` : nomeCategoria ? ` em ${nomeCategoria}` : ""
      }`;

  const introRadar =
    resultados.length === 0 && porAmostra
      ? "Peça no Radar: as lojas da região leem o pedido e mandam ofertas. Você não precisa digitar de novo."
      : "Não achamos isso por aqui. Peça no Radar: as lojas da região leem o pedido e mandam ofertas. Você não precisa digitar de novo.";

  return (
    <main className="flex min-h-screen flex-col bg-fundo pb-reserva-nav text-texto md:pb-0">
      <CabecalhoPro />

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-4 md:px-6 md:py-6">
        {/* 1. A pergunta e o campo: o primeiro e mais forte elemento da tela. */}
        <section aria-labelledby="pergunta" className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h1 id="pergunta" className="text-vitrine font-bold text-beringela">
              O que você procura?
            </h1>
            <p className="text-base text-texto-suave">
              Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região.
            </p>
          </div>

          <form role="search" onSubmit={(e) => e.preventDefault()} className="flex flex-col">
            <label htmlFor="pro-busca" className="sr-only">
              O que você procura?
            </label>
            <div className={classesGrupoCampo}>
              <input
                id="pro-busca"
                type="search"
                name="q"
                value={texto}
                onChange={(e) => mudarTexto(e.target.value)}
                placeholder="Ex.: geladeira, sofá, trator"
                enterKeyHint="search"
                autoComplete="off"
                maxLength={120}
                className={classesEntradaGrupo}
              />
              <button
                type="submit"
                aria-label="Buscar"
                className="grid size-toque shrink-0 place-items-center rounded-campo text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro"
              >
                <Search className="size-5" aria-hidden />
              </button>
            </div>
          </form>

          {/* 2. Atalhos de categoria: uma linha rolável no celular, quebra de linha no computador. */}
          <div role="group" aria-label="Categorias" className="flex snap-x gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
            <Chip ativo={categoria === null} onClick={() => mudarCategoria(null)} className="snap-start shrink-0">
              Tudo
            </Chip>
            {atalhos.map((c) => (
              <Chip
                key={c.slug}
                ativo={categoria === c.slug}
                onClick={() => mudarCategoria(categoria === c.slug ? null : c.slug)}
                icone={<IconeCategoria nome={ICONE_CATEGORIA[c.slug]} />}
                className="snap-start shrink-0"
              >
                {c.nome}
              </Chip>
            ))}
          </div>
        </section>

        {/* 3. Resultado. No computador, o anúncio escolhido fica à direita; no celular, aparece em cima da lista. */}
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-3 lg:items-start lg:gap-6">
          {detalhe && (
            <aside
              aria-label="Anúncio escolhido"
              className={`${emFoco ? "flex" : "hidden"} flex-col lg:sticky lg:top-20 lg:order-last lg:flex`}
            >
              <DetalheAnuncio
                anuncio={detalhe}
                avisoZap={avisoZap}
                onZap={() => setAvisoZap(true)}
                onFechar={emFoco ? () => setEscolhidoId(null) : undefined}
              />
            </aside>
          )}

          <div className="flex flex-col gap-6 lg:col-span-2">
            {/* Os anúncios: o card inteiro toca e abre o detalhe ao lado (o botão cobre o card). */}
            <section aria-labelledby="resultados-titulo" className="flex flex-col gap-3">
              <h2 id="resultados-titulo" className="text-lg font-semibold text-beringela" aria-live="polite">
                {tituloResultados}
              </h2>
              {resultados.length > 0 && (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {resultados.map((a, i) => {
                    const marcado = emFoco?.id === a.id; // anel só quando a pessoa escolheu
                    return (
                      <li
                        key={a.id}
                        className={`relative flex rounded-card [&>article]:flex-1 ${marcado ? "ring-2 ring-beringela" : ""}`}
                      >
                        <CardAnuncio anuncio={a} semLink prioridade={i < 2} />
                        <button
                          type="button"
                          onClick={() => escolher(a.id)}
                          aria-label={`Ver detalhes: ${formatarNome(a.titulo)}`}
                          className="absolute inset-0 rounded-card focus-visible:outline-3 focus-visible:outline-laranja-escuro"
                        />
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* 4. Sem resultado: o pedido no Radar na mesma tela, com o texto já no campo. */}
            {resultados.length === 0 && (
              <BlocoRadar
                intro={introRadar}
                pedido={valorPedido}
                enviado={enviado}
                onPedido={(valor) => {
                  setPedidoEditado(valor);
                  setEnviado(false);
                }}
                onEnviar={enviarPedido}
                onOutro={pedirOutra}
              />
            )}

            {/* 5. De apoio: lojas e pedidos, sem disputar com a pergunta. */}
            <BlocoLojas lojas={dados.lojas} />
            {dados.pedidos.length > 0 && <BlocoPedidos pedidos={dados.pedidos} />}
          </div>
        </div>

        <footer className="text-legenda text-texto-suave">Mercado da Região · aqui a sua cidade aparece.</footer>
      </div>

      <BarraInferior />
    </main>
  );
}
