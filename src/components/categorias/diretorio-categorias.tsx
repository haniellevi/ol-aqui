"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { CampoBusca } from "@/components/busca/campo-busca";
import { comParametros, type ParametrosUrl } from "@/components/busca/parametros";
import { Botao } from "@/components/ui/botao";
import { Card } from "@/components/ui/card";
import { CirculoCategoria } from "@/components/ui/icone-categoria";
import { Vazio } from "@/components/ui/vazio";
import { linkCanonico, nomeCaminho, percorrerLeve, semAcento, type CategoriaLeve, type NoLeve } from "@/lib/categorias-arvore";

const GRADE = "grid grid-flow-row-dense gap-2 @2xs:grid-cols-2 @2xl:grid-cols-3 @4xl:grid-cols-4";
const ITEM = "flex min-h-toque min-w-0 items-center gap-1 rounded-campo px-2 py-1 text-sm leading-tight text-beringela hover:bg-selecao focus-visible:outline-3 focus-visible:outline-laranja-escuro sm:gap-2 sm:text-base @max-3xs:px-1";
const RAIZ = "bg-cartao font-semibold ring-1 ring-borda";
const palavras = (texto: string) => semAcento(texto).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Fechar também as linhas de cima deslocaria o botão que a pessoa acabou de tocar.
function fecharNaMesmaLinha(atual: HTMLDetailsElement) {
  const grade = atual.closest("ul");
  if (!atual.open || !grade) return;
  const abertas = grade.querySelectorAll<HTMLDetailsElement>(":scope > li > details[open]");
  for (const outra of abertas) {
    if (outra !== atual && outra.offsetTop === atual.offsetTop) outra.open = false;
  }
}

export function DiretorioCategorias({ arvore, filtros }: { arvore: CategoriaLeve[]; filtros: ParametrosUrl }) {
  const [busca, setBusca] = useState("");
  const sufixo = comParametros("", filtros);
  const href = (caminho: CategoriaLeve[]) => linkCanonico(caminho) + sufixo;
  const termos = palavras(busca);
  const resultados = termos.length ? percorrerLeve(arvore).filter(({ no }) => {
    const partes = palavras(no.nome);
    return termos.every((t) => partes.some((p) => p.startsWith(t)));
  }) : null;

  function item({ no, caminho }: NoLeve) {
    const raiz = caminho.length === 1;
    const Nome = raiz ? "h2" : "span";
    const nome = (
      <>
        {raiz && <CirculoCategoria nome={no.icone} className="size-7!" />}
        <Nome className="min-w-0 flex-1 [overflow-wrap:anywhere]">{no.nome}</Nome>
      </>
    );
    const classes = `${ITEM} ${raiz ? RAIZ : ""}`;
    if (!no.filhas.length) return (
      <li key={no.id}>
        <Link prefetch={false} href={href(caminho)} className={classes}>
          {nome}
          <ChevronRight className="size-3.5 shrink-0 text-texto-suave" aria-hidden />
        </Link>
      </li>
    );

    // A grade preenche a linha ao lado do resumo, mesmo com as opções abertas logo abaixo.
    const painel = `opcoes-${no.slug}`;
    return (
      <li key={no.id} className="contents">
        <details onToggle={(e) => fecharNaMesmaLinha(e.currentTarget)} className="peer group min-w-0">
          <summary aria-controls={painel} className={`${classes} cursor-pointer list-none group-open:bg-selecao group-open:ring-1 group-open:ring-beringela [&::-webkit-details-marker]:hidden`}>
            {nome}
            <ChevronDown className="size-3.5 shrink-0 group-open:rotate-180" aria-hidden />
          </summary>
        </details>
        <Card id={painel} className="col-span-full hidden gap-2 overflow-visible p-2 peer-open:flex @max-3xs:px-1">
          <Link prefetch={false} href={href(caminho)} className={`${ITEM} bg-selecao font-semibold [overflow-wrap:anywhere]`}>
            Ver tudo em {no.nome}
            <ChevronRight className="ml-auto size-4 shrink-0" aria-hidden />
          </Link>
          <ul className={GRADE}>
            {no.filhas.map((filha) => item({ no: filha, caminho: [...caminho, filha] }))}
          </ul>
        </Card>
      </li>
    );
  }

  return (
    <>
      <div className="max-w-md min-w-0 grow basis-32">
        <CampoBusca id="busca-categorias" rotulo="Filtrar categorias" placeholder="Filtrar"
          valor={busca} filtroLocal={{ aoDigitar: setBusca, rotuloLimpar: "Limpar busca de categorias" }} />
      </div>
      <span role="status" className="sr-only">
        {resultados && (resultados.length === 1 ? "1 categoria encontrada" : `${resultados.length} categorias encontradas`)}
      </span>
      {resultados?.length === 0 ? (
        <Vazio titulo="Nenhuma categoria encontrada">
          <Botao variante="secundario" tamanho="toque" onClick={() => {
            setBusca("");
            document.getElementById("busca-categorias")?.focus();
          }}>Ver todas as categorias</Botao>
        </Vazio>
      ) : (
        <ul className={`w-full ${GRADE}`}>
          {resultados ? resultados.map(({ no, caminho }) => (
            <li key={no.id}>
              <Link prefetch={false} href={href(caminho)} className={`${ITEM} ${RAIZ}`}>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  {no.nome}
                  {caminho.length > 1 && (
                    <span className="block text-legenda font-normal text-texto-suave">{nomeCaminho(caminho.slice(0, -1))}</span>
                  )}
                </span>
                <ChevronRight className="size-3.5 shrink-0 text-texto-suave" aria-hidden />
              </Link>
            </li>
          )) : arvore.map((no) => item({ no, caminho: [no] }))}
        </ul>
      )}
    </>
  );
}
