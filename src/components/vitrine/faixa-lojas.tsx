"use client";

import { formatarNome } from "@/lib/formatar-nome";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, ShieldCheck } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Badge } from "@/components/ui/badge";
import { Chip } from "@/components/ui/chip";
import { IconeCategoria } from "@/components/ui/icone-categoria";
import { AvatarVitrine } from "@/components/vitrine/avatar-vitrine";
import { inteiro, linkLoja } from "@/lib/formato";
import type { TipoLoja } from "@/lib/tipos-de-loja";

// A home mostra a fileira de lojas. A busca fica no catálogo /lojas.
type LojaFaixa = { id: string; slug: string; nome: string; logo_url: string | null; verificada: boolean; produtos: number; patrocinada?: boolean; tipos: string[] };

const SETA =
  "grid size-11 shrink-0 place-items-center rounded-campo border border-borda bg-cartao text-beringela " +
  "hover:bg-selecao focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro";

export function FaixaLojas({ titulo, lojas, tipos }: { titulo: string; lojas: LojaFaixa[]; tipos: TipoLoja[] }) {
  const [tipo, setTipo] = useState<string | null>(null);
  const fila = useRef<HTMLUListElement>(null);
  const [rolar, setRolar] = useState({ antes: false, depois: false });

  const visiveis = useMemo(() => lojas.filter((l) => !tipo || l.tipos.includes(tipo)), [lojas, tipo]);

  useEffect(() => {
    const ul = fila.current;
    if (!ul || visiveis.length < 2) return;
    const medir = () => {
      const antes = ul.scrollLeft > 4;
      const depois = ul.scrollLeft + ul.clientWidth < ul.scrollWidth - 4;
      setRolar((atual) => atual.antes === antes && atual.depois === depois ? atual : { antes, depois });
    };
    const tamanho = new ResizeObserver(medir);
    medir();
    tamanho.observe(ul);
    ul.addEventListener("scroll", medir, { passive: true });
    return () => {
      tamanho.disconnect();
      ul.removeEventListener("scroll", medir);
    };
  }, [visiveis]);

  function andar(lado: 1 | -1) {
    const ul = fila.current;
    if (!ul) return;
    const movimentoReduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ul.scrollBy({ left: lado * Math.max(88, ul.clientWidth * 0.8), behavior: movimentoReduzido ? "instant" : "smooth" });
  }

  const unica = lojas.length === 1;
  return (
    <section aria-labelledby="titulo-lojas" className={`flex min-w-0 rounded-card border border-borda bg-cartao p-2 md:px-3 ${unica ? "flex-wrap items-center justify-between gap-2" : "flex-col gap-1"}`}>
      <div className={unica ? "flex min-w-0 flex-1 basis-28 flex-col items-start gap-2 pl-1" : "flex flex-wrap items-center justify-between gap-2"}>
        <h2 id="titulo-lojas" className="min-w-0 text-lg font-semibold [overflow-wrap:anywhere] text-beringela">{titulo}</h2>
        <Botao href="/lojas" variante="texto" tamanho="toque" className={unica ? "px-0" : "shrink-0 px-2"}>Ver todas</Botao>
      </div>
      {lojas.length > 0 && (
        <>
          <div className={`flex min-w-0 flex-wrap items-center justify-end gap-2 md:gap-3 ${unica ? "basis-36" : ""}`}>
            {visiveis.length > 0 ? (
              <div className="relative min-w-0 flex-1 basis-28">
                <ul ref={fila} id="lojas-da-regiao" aria-label="Lojas da região" className="flex min-w-0 snap-x [scrollbar-width:none] gap-2 overflow-x-auto py-1">
                  {visiveis.map((l) => {
                    const nome = formatarNome(l.nome);
                    return (
                      <li key={l.id} className="max-w-full shrink-0 snap-start">
                        <Link prefetch={false} href={linkLoja(l.slug)} title={nome} className={`olaki-toque relative grid max-w-full grid-rows-[minmax(0,1fr)_auto] overflow-hidden rounded-card border border-borda bg-cartao hover:border-beringela focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro md:w-36 ${unica ? "w-36" : "w-28"}`}>
                          <div className="h-16 md:h-20">
                            <AvatarVitrine nome={l.nome} logo={l.logo_url} tamanho="cartao" />
                          </div>
                          <span className="flex min-h-10 flex-col justify-center gap-0.5 border-t border-borda bg-cartao px-2 py-1 text-legenda leading-tight font-semibold text-beringela">
                            <span className="line-clamp-2 [overflow-wrap:anywhere]">{nome}</span>
                            <span className="font-normal text-texto-suave">{inteiro(l.produtos)} {l.produtos === 1 ? "anúncio" : "anúncios"}</span>
                            {l.patrocinada && <Badge variant="featured" className="font-semibold">Patrocinado</Badge>}
                            {l.verificada && (
                              <span className="flex items-center gap-1 font-normal text-texto-suave">
                                <ShieldCheck className="size-3.5 shrink-0 text-verde-escuro" aria-hidden />
                                Loja verificada
                              </span>
                            )}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {visiveis.length > 1 && rolar.antes && (
                  <button type="button" onClick={() => andar(-1)} aria-label="Ver lojas anteriores" aria-controls="lojas-da-regiao" className={`${SETA} absolute top-1/2 left-0 -translate-y-1/2 shadow-1`}>
                    <ChevronLeft className="size-4" aria-hidden />
                  </button>
                )}
              </div>
            ) : (
              <p role="status" className="min-w-0 text-legenda leading-4 text-texto-suave">Nenhuma loja encontrada.</p>
            )}

            {visiveis.length > 1 && (rolar.depois || rolar.antes) && (
              <button type="button" onClick={() => andar(1)} disabled={!rolar.depois} aria-label="Ver mais lojas" aria-controls="lojas-da-regiao" className={`${SETA} disabled:opacity-40`}>
                <ChevronRight className="size-4" aria-hidden />
              </button>
            )}
          </div>

          {tipos.length > 1 && (
            <div role="group" aria-label="Tipo de loja" className="flex [scrollbar-width:none] gap-2 overflow-x-auto px-1 py-1">
              <Chip tamanho="toque" ativo={!tipo} onClick={() => setTipo(null)}>Todos os tipos</Chip>
              {tipos.map((t) => (
                <Chip tamanho="toque" key={t.slug} ativo={tipo === t.slug} icone={<IconeCategoria nome={t.icone} />} onClick={() => setTipo(tipo === t.slug ? null : t.slug)}>
                  {t.nome}
                </Chip>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
