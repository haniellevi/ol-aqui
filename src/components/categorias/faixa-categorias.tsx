import Link from "next/link";
import { Ellipsis } from "lucide-react";
import { CirculoCategoria } from "@/components/ui/icone-categoria";
import { linkCategoria } from "@/lib/formato";
import type { CategoriaLeve } from "@/lib/categorias-arvore";
import { TodasCategorias } from "./todas-categorias";

// Início no celular: fileira de categorias com rolagem para o lado (as com mais anúncios na região
// primeiro; as vazias já vêm fora). A última, "Todas", abre a folha com busca e os 3 níveis.

const ITEM =
  // Largura: cresce com o nome até 96 px (`max-w-24`), para "Celulares e telefonia" caber em duas linhas;
  // nunca fica menor que a palavra mais comprida (`min-w-min`), para não cortar palavra ao meio.
  // O piso de 72 px é do `li` (`CAIXA`). O fundo ao passar o mouse é `fundo`: a faixa fica sobre cartão branco.
  "olaki-toque flex max-w-24 min-w-min grow flex-col items-center gap-1 rounded-card px-1 py-1.5 text-center text-sm font-semibold leading-tight text-texto " +
  "hover:bg-fundo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro";

const CAIXA = "flex min-w-18 shrink-0 snap-start";

export function FaixaCategorias({ arvore, soComAnuncios, className = "" }: { arvore: CategoriaLeve[]; soComAnuncios: boolean; className?: string }) {
  if (!arvore.length) return null;
  return (
    <nav aria-label="Categorias" className={className}>
      <ul className="-mx-4 flex snap-x gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {arvore.map((c) => (
          <li key={c.id} className={CAIXA}>
            <Link href={linkCategoria(c.slug)} className={ITEM}>
              <CirculoCategoria nome={c.icone} className="size-12 border border-borda" />
              <span className="line-clamp-2 max-w-full">{c.nome}</span>
            </Link>
          </li>
        ))}
        <li className={CAIXA}>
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
