"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/utils";
import type { RespostaResumo } from "@/lib/resumo-anuncio";

// Início no computador (DESIGN.md, seção 9, "Painel do anúncio"): clicar num card escolhe o anúncio e o
// painel ao lado mostra o resumo dele, sem sair da lista. Este arquivo guarda só a escolha e a casca do
// card; o desenho do painel fica em painel-anuncio.tsx. O card continua um link comum: sem JavaScript,
// com Ctrl/Cmd/Shift/Alt + clique, com o botão do meio e abaixo de 1024 px ele abre a página do anúncio.

/** Largura a partir da qual o painel existe (o `lg` do Tailwind). */
export const LARGURA_PAINEL = "(min-width: 1024px)";

type Clique = { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean };

/** Clique simples (botão esquerdo, sem tecla de atalho) no link de um anúncio. */
export function ehCliqueDeEscolha(e: Clique, href: string | null | undefined): boolean {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return false;
  return typeof href === "string" && href.startsWith("/anuncio/");
}

const CAMADAS = 'dialog[open], [role="dialog"], [role="menu"], [role="listbox"]';

/**
 * Há uma lista, um menu ou uma janela na tela agora? Só conta o que está à vista: a lista de sugestões
 * da busca fica sempre na página, escondida (`hidden`), e não pode segurar o Esc do painel.
 */
export function haCamadaAberta(pagina: Pick<Document, "querySelectorAll">): boolean {
  return Array.from(pagina.querySelectorAll(CAMADAS)).some((el) => el.getClientRects().length > 0);
}

export type Escolha = {
  id: string;
  /** Endereço do card que abriu o painel (leva a volta para a lista). */
  href: string;
  /** Número do pedido: muda a cada abertura, para contar uma visualização por abertura. */
  pedido: number;
} & (
  | { fase: "buscando" | "fora_do_ar" | "erro" }
  | { fase: "pronto"; resposta: Extract<RespostaResumo, { ok: true }> }
);

type Contexto = {
  escolha: Escolha | null;
  escolher: (id: string, link: HTMLAnchorElement) => void;
  fechar: () => void;
  tentarDeNovo: () => void;
  painel: RefObject<HTMLElement | null>;
};

const ContextoEscolha = createContext<Contexto | null>(null);

/** Para o painel: a escolha de agora (null fora de `EscolhaAnuncio`). */
export const useEscolha = () => useContext(ContextoEscolha);

/** Fica no lugar do `<main>` do Início. Guarda o anúncio escolhido e fecha o painel quando `chave` muda. */
export function EscolhaAnuncio({ carregar, chave, className, children }: {
  /** Busca o resumo do anúncio clicado (ação do servidor). */
  carregar: (id: string) => Promise<RespostaResumo>;
  /** Identifica a lista na tela (filtros e página): mudou, o painel fecha. */
  chave: string;
  className?: string;
  children: ReactNode;
}) {
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const pedido = useRef(0);
  const origem = useRef<HTMLAnchorElement | null>(null);
  const painel = useRef<HTMLElement | null>(null);

  const buscar = useCallback((id: string, href: string) => {
    const n = ++pedido.current;
    setEscolha({ id, href, pedido: n, fase: "buscando" });
    carregar(id)
      .catch((): RespostaResumo => ({ ok: false, motivo: "erro" }))
      .then((r) => {
        // Resposta atrasada de um card que já não é o escolhido: descartada.
        if (pedido.current !== n) return;
        setEscolha(r.ok ? { id, href, pedido: n, fase: "pronto", resposta: r } : { id, href, pedido: n, fase: r.motivo });
      });
  }, [carregar]);

  const fechar = useCallback(() => {
    pedido.current++;
    setEscolha(null);
    if (origem.current?.isConnected) origem.current.focus({ preventScroll: true });
    origem.current = null;
  }, []);

  // A lista mudou (filtro, página): o anúncio escolhido pode nem estar mais nela.
  useEffect(() => {
    pedido.current++;
    origem.current = null;
    setEscolha(null);
  }, [chave]);

  // Ao abrir ou trocar de anúncio, o foco vai para o painel.
  const pedidoAberto = escolha?.pedido;
  useEffect(() => {
    if (pedidoAberto != null) painel.current?.focus({ preventScroll: true });
  }, [pedidoAberto]);

  // Esc fecha o painel, menos quando há uma janela por cima (ex.: fotos em tela cheia).
  // Também não fecha quando a tecla foi dada num campo (a busca usa Esc para as sugestões) nem com um
  // menu aberto e à vista. A janela ficou com menos de 1024 px: o painel já some pelo CSS e a escolha é desfeita.
  const aberto = escolha != null;
  useEffect(() => {
    if (!aberto) return;
    const largura = window.matchMedia(LARGURA_PAINEL);
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || !largura.matches) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      if (haCamadaAberta(document)) return;
      fechar();
    };
    const encolheu = () => {
      if (largura.matches) return;
      pedido.current++;
      origem.current = null;
      setEscolha(null);
    };
    document.addEventListener("keydown", tecla);
    largura.addEventListener("change", encolheu);
    return () => {
      document.removeEventListener("keydown", tecla);
      largura.removeEventListener("change", encolheu);
    };
  }, [aberto, fechar]);

  const valor = useMemo<Contexto>(() => ({
    escolha,
    escolher: (id, link) => {
      // Mesmo card de novo, já aberto: só devolve o foco ao painel.
      if (escolha?.id === id && escolha.fase !== "erro") {
        painel.current?.focus({ preventScroll: true });
        return;
      }
      origem.current = link;
      buscar(id, link.getAttribute("href") ?? "");
    },
    fechar,
    tentarDeNovo: () => { if (escolha) buscar(escolha.id, escolha.href); },
    painel,
  }), [escolha, buscar, fechar]);

  return (
    <ContextoEscolha.Provider value={valor}>
      <main data-painel={aberto ? "aberto" : undefined} className={cn("group/escolha", className)}>
        {children}
      </main>
    </ContextoEscolha.Provider>
  );
}

/** Casca em volta de um `CardAnuncio` já desenhado. Fora de `EscolhaAnuncio` não muda nada no card. */
export function CardEscolhivel({ id, children }: { id: string; children: ReactNode }) {
  const contexto = useContext(ContextoEscolha);
  const casca = useRef<HTMLDivElement>(null);
  const escolhido = contexto?.escolha?.id === id;

  // O link é desenhado pelo CardAnuncio (peça do servidor): a marca de "escolhido" entra por aqui.
  useEffect(() => {
    const link = casca.current?.querySelector('a[href^="/anuncio/"]');
    if (!link) return;
    if (escolhido) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
    // A grade perde colunas quando o painel abre: o card escolhido pode mudar de linha. Continua à vista.
    if (escolhido && window.matchMedia(LARGURA_PAINEL).matches) casca.current?.scrollIntoView({ block: "nearest" });
  }, [escolhido]);

  function aoClicar(e: MouseEvent<HTMLDivElement>) {
    if (!contexto) return;
    const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
    // Só o link do anúncio abre o painel; o coração (botão ou link para entrar) segue sozinho.
    if (!link || !e.currentTarget.contains(link) || !ehCliqueDeEscolha(e, link.getAttribute("href"))) return;
    if (!window.matchMedia(LARGURA_PAINEL).matches) return;
    e.preventDefault();
    contexto.escolher(id, link);
  }

  return (
    <div
      ref={casca}
      data-escolhivel
      onClickCapture={aoClicar}
      className={cn("flex w-full scroll-mt-24 scroll-mb-4 flex-col rounded-card [&>article]:flex-1",
        // O contorno acompanha o painel: só de 1024 px para cima.
        escolhido && "lg:ring-2 lg:ring-beringela",
      )}
    >
      {children}
    </div>
  );
}
