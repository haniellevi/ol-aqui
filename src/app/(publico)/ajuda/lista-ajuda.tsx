"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ShieldAlert } from "lucide-react";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Markdown, textoPuro } from "@/components/paginas/markdown";
import { Botao } from "@/components/ui/botao";
import { Card } from "@/components/ui/card";
import { Vazio } from "@/components/ui/vazio";
import type { AjudaCategoria, AjudaPergunta } from "@/lib/tipos-paginas";

function normal(t: string) {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function ListaAjuda({
  categorias,
  perguntas,
  extras = {},
}: {
  categorias: AjudaCategoria[];
  perguntas: AjudaPergunta[];
  /** Conteúdo a mais no fim de uma categoria (ex.: preços de hoje em "destaques"). */
  extras?: Record<string, ReactNode>;
}) {
  const [busca, setBusca] = useState("");
  const lista = useRef<HTMLDivElement>(null);
  const termo = normal(busca.trim());
  const palavras = termo.split(/\s+/);

  // Só indexa perguntas de assuntos disponíveis. A busca nunca sai desta página.
  const assuntos = useMemo(() => categorias.map((c) => ({
    c,
    itens: perguntas.filter((p) => p.categoria === c.slug).map((p) => ({
      p, indice: normal(`${c.nome} ${p.pergunta} ${textoPuro(p.resposta)}`),
    })),
  })), [categorias, perguntas]);
  const grupos = assuntos
    .map(({ c, itens }) => ({ c, itens: termo ? itens.filter(({ indice }) => palavras.every((t) => indice.includes(t))) : itens }))
    .filter(({ c, itens }) => itens.length > 0 || (!termo && extras[c.slug]));
  const total = grupos.reduce((n, grupo) => n + grupo.itens.length, 0);

  // Preserva links de assuntos, perguntas e títulos dentro das respostas.
  useEffect(() => {
    function abrirDestino() {
      const alvo = document.getElementById(window.location.hash.slice(1));
      if (!alvo || !lista.current?.contains(alvo)) return;
      let painel = alvo.closest("details");
      while (painel) {
        painel.open = true;
        painel = painel.parentElement?.closest("details") ?? null;
      }
      alvo.scrollIntoView({ block: "start" });
    }
    abrirDestino();
    window.addEventListener("hashchange", abrirDestino);
    return () => window.removeEventListener("hashchange", abrirDestino);
  }, []);

  return (
    <div ref={lista} className="@container flex min-w-0 flex-col gap-2">
      <CampoBusca id="busca-ajuda" rotulo="Buscar na ajuda" placeholder="Buscar na ajuda" maxLength={80}
        valor={busca} filtroLocal={{ aoDigitar: setBusca, rotuloLimpar: "Limpar busca na Ajuda" }} />
      <p role="status" className={termo && total ? "text-sm text-texto-suave" : "sr-only"}>
        {termo && (total === 1 ? "1 resposta encontrada." : `${total} respostas encontradas.`)}
      </p>
      {termo && total === 0 && (
        <Vazio titulo="Nenhuma resposta encontrada" texto="Tente outra palavra ou fale com a equipe." className="gap-2 p-3">
          <Botao variante="secundario" tamanho="toque" onClick={() => { setBusca(""); document.getElementById("busca-ajuda")?.focus(); }}>
            Ver todos os assuntos
          </Botao>
        </Vazio>
      )}

      {grupos.length > 0 && (
        <Card className="gap-2 py-0 @max-3xs:-mx-2">
          {grupos.map(({ c, itens }) => (
            <details key={c.slug} id={`ajuda-${c.slug}`} className="group/assunto scroll-mt-20" open={!!termo}>
              <summary className={`cursor-pointer list-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro [&::-webkit-details-marker]:hidden ${c.slug === "seguranca" ? "bg-aviso-fundo" : "hover:bg-fundo"}`}>
                <h2 id={`titulo-ajuda-${c.slug}`} className="flex min-h-toque scroll-mt-20 items-center gap-2 px-3 py-1 text-base font-semibold text-beringela @max-3xs:gap-1 @max-3xs:px-2">
                  <span className="min-w-0 flex-1 @3xs:contents">
                    {c.slug === "seguranca" && <ShieldAlert className="size-5 shrink-0 text-laranja-escuro @max-3xs:mr-1 @max-3xs:inline" aria-hidden />}
                    <span className="min-w-0 flex-1">{c.nome}</span>
                    {itens.length > 0 && (
                      <span className="text-legenda font-normal text-texto-suave tabular-nums @max-3xs:ml-1">
                        {itens.length}<span className="sr-only">{itens.length === 1 ? " pergunta" : " perguntas"}</span>
                      </span>
                    )}
                  </span>
                  <ChevronDown className="size-4 shrink-0 group-open/assunto:rotate-180" aria-hidden />
                </h2>
              </summary>
              <div className="flex flex-col gap-2 px-3 pt-2 pb-3">
                {c.descricao && <p className="text-sm text-texto-suave">{c.descricao}</p>}
                {itens.map(({ p }) => (
                  <details key={p.id} id={`pergunta-${p.id}`} className="group/pergunta scroll-mt-20 border-t border-borda" open={!!termo && total <= 3}>
                    <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 py-1 text-base font-semibold focus-visible:outline-3 focus-visible:outline-laranja-escuro @max-3xs:gap-1 [&::-webkit-details-marker]:hidden">
                      <span className="min-w-0 flex-1">{p.pergunta}</span>
                      <ChevronDown className="size-4 shrink-0 group-open/pergunta:rotate-180" aria-hidden />
                    </summary>
                    <div id={`resposta-${p.id}`} className="scroll-mt-20 pt-2">
                      <Markdown texto={p.resposta} prefixo={`resposta-${p.id}-`} />
                    </div>
                  </details>
                ))}
                {extras[c.slug]}
              </div>
            </details>
          ))}
        </Card>
      )}
    </div>
  );
}
