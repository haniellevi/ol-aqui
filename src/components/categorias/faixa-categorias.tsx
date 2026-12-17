"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Ellipsis } from "lucide-react";
import { CirculoCategoria } from "@/components/ui/icone-categoria";
import { linkCategoria } from "@/lib/formato";
import type { CategoriaLeve } from "@/lib/categorias-arvore";
import type { ParametrosUrl } from "@/components/busca/parametros";
import { DiretorioCategorias } from "./diretorio-categorias";

// O diretório já exibe a árvore completa e dispensa a folha da faixa horizontal.
const TodasCategorias = dynamic(() => import("./todas-categorias").then((m) => m.TodasCategorias));

// Início no celular: fileira de categorias com rolagem para o lado (as com mais anúncios na região
// primeiro; as vazias já vêm fora). A última, "Todas", abre a folha com busca e os 3 níveis.

const ITEM =
  "olaki-toque flex w-18 flex-col items-center gap-1 rounded-card px-1 py-1.5 text-center text-sm font-semibold leading-tight text-texto " +
  "hover:bg-cartao focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro";

type Props = { arvore: CategoriaLeve[] } & (
  | { modo: "diretorio"; filtros: ParametrosUrl }
  | { modo?: "faixa"; soComAnuncios: boolean; className?: string }
);

export function FaixaCategorias(props: Props) {
  if (props.modo === "diretorio") return <DiretorioCategorias arvore={props.arvore} filtros={props.filtros} />;
  const { arvore, soComAnuncios, className = "" } = props;
  if (!arvore.length) return null;
  return (
    <nav aria-label="Categorias" className={className}>
      <ul className="-mx-4 flex snap-x [scrollbar-width:none] gap-1 overflow-x-auto px-4 pb-1">
        {arvore.map((c) => (
          <li key={c.id} className="shrink-0 snap-start">
            <Link prefetch={false} href={linkCategoria(c.slug)} className={ITEM}>
              <CirculoCategoria nome={c.icone} className="size-12 border border-borda" />
              <span className="line-clamp-2 max-w-full break-words hyphens-auto">{c.nome}</span>
            </Link>
          </li>
        ))}
        <li className="shrink-0 snap-start">
          <TodasCategorias arvore={arvore} soComAnuncios={soComAnuncios} className={`${ITEM} cursor-pointer`}>
            <span className="grid size-12 place-items-center rounded-full border-2 border-borda bg-cartao text-beringela">
              <Ellipsis className="size-6" aria-hidden />
            </span>
            <span>Todas</span>
          </TodasCategorias>
        </li>
      </ul>
    </nav>
  );
}
