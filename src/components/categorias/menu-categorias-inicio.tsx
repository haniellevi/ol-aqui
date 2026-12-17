"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ChevronDown, LayoutGrid } from "lucide-react";
import { CirculoCategoria } from "@/components/ui/icone-categoria";
import { linkCategoria } from "@/lib/formato";

type CategoriaMenu = { id: string; slug: string; nome: string; icone: string };

const item = "flex min-h-toque min-w-0 items-center gap-1 rounded-campo px-1 py-1 text-sm font-semibold text-beringela hover:bg-selecao focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro md:gap-2 md:px-2";

export function MenuCategoriasInicio({ categorias }: { categorias: CategoriaMenu[] }) {
  const menu = useRef<HTMLDetailsElement>(null);
  const botao = useRef<HTMLElement>(null);

  useEffect(() => {
    const fecharFora = (evento: PointerEvent) => {
      const atual = menu.current;
      if (atual?.open && evento.target instanceof Node && !atual.contains(evento.target)) atual.open = false;
    };
    document.addEventListener("pointerdown", fecharFora);
    return () => document.removeEventListener("pointerdown", fecharFora);
  }, []);

  return (
    <details ref={menu} className="group relative shrink-0"
      onKeyDown={(evento) => {
        if (evento.key !== "Escape" || !evento.currentTarget.open) return;
        evento.stopPropagation();
        evento.currentTarget.open = false;
        botao.current?.focus();
      }}
      onBlur={(evento) => {
        if (evento.relatedTarget && !evento.currentTarget.contains(evento.relatedTarget)) evento.currentTarget.open = false;
      }}
    >
      <summary ref={botao} title="Categorias" className="flex min-h-toque min-w-toque cursor-pointer list-none items-center justify-center gap-1 rounded-campo border border-borda bg-cartao px-1 text-sm font-semibold text-beringela hover:bg-selecao focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro sm:gap-2 sm:px-3 [&::-webkit-details-marker]:hidden">
        <LayoutGrid className="size-4 shrink-0" aria-hidden />
        <span className="max-[360px]:sr-only">Categorias</span>
        <ChevronDown className="hidden size-4 shrink-0 group-open:rotate-180 min-[480px]:block" aria-hidden />
      </summary>
      <nav aria-label="Categorias de anúncios"
        className="@container absolute top-full left-0 z-40 mt-2 max-h-[min(28rem,60dvh)] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-card border border-borda bg-cartao p-2 shadow-2 md:w-[30rem]"
      >
        <Link prefetch={false} href="/categorias" className={`${item} justify-center bg-selecao`}>
          <LayoutGrid className="size-4 shrink-0" aria-hidden />
          Todas as categorias
        </Link>
        <ul className="mt-2 grid gap-2 @3xs:grid-cols-2">
          {categorias.map((c) => (
            <li key={c.id} className="min-w-0">
              <Link prefetch={false} href={linkCategoria(c.slug)} className={item}>
                <CirculoCategoria nome={c.icone} className="size-7!" />
                <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">{c.nome}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </details>
  );
}
