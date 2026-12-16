import type { Metadata } from "next";
import { Voltar } from "@/components/ui/voltar";
import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { listarCategorias } from "@/lib/dados/categorias";
import { CirculoCategoria } from "@/components/ui/icone-categoria";
import { Vazio } from "@/components/ui/vazio";
import { Botao } from "@/components/ui/botao";
import { linkCanonico } from "@/lib/categorias-arvore";
import { linkCategoria } from "@/lib/formato";

// T3 · Todas as categorias (vêm da tabela categorias, gerenciada no painel).
export const metadata: Metadata = {
  title: "Todas as categorias",
  description: "Veículos, agro, imóveis, casa, eletrônicos, moda, serviços, empregos e mais na sua região.",
};

export default async function PaginaCategorias() {
  const categorias = await listarCategorias("menu");

  return (
    <main data-comprador className="@container mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-2 md:gap-3 md:py-4">
      <header className="flex items-center gap-2">
        <Voltar compacto />
        <h1 className="text-titulo font-semibold text-beringela">Todas as categorias</h1>
      </header>
      {categorias.length === 0 ? (
        <Vazio titulo="Não conseguimos carregar as categorias." texto="Confira a internet e tente de novo.">
          <Botao href="/categorias" tamanho="acao">Tentar de novo</Botao>
        </Vazio>
      ) : (
        <ul className="flex flex-wrap items-start gap-2 sm:grid sm:grid-cols-2 lg:grid-cols-3">
          {categorias.map((p) => (
            <li key={p.id} className="max-w-full grow basis-full rounded-card border border-borda bg-cartao max-sm:has-[details[open]]:basis-full! sm:min-w-0 @2xs:basis-2/5">
              <section aria-labelledby={`cat-${p.slug}`}>
                {p.filhas.length > 0 && (
                  <details className="group">
                    <summary className="flex min-h-toque cursor-pointer list-none items-center gap-1 rounded-campo px-2 py-1 text-base leading-tight font-semibold text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro sm:gap-2 sm:px-3 [&::-webkit-details-marker]:hidden">
                      <CirculoCategoria nome={p.icone} className="size-8!" />
                      <h2 id={`cat-${p.slug}`} className="min-w-0 flex-auto break-words">{p.nome}</h2>
                      <ChevronDown className="size-3.5 shrink-0 group-open:rotate-180" aria-hidden />
                    </summary>
                    <ul className="grid gap-2 border-t border-borda p-2 @2xs:max-sm:grid-cols-2">
                      <li className="col-span-full">
                        <Link prefetch={false} href={linkCategoria(p.slug)} className="flex min-h-toque items-center rounded-campo bg-selecao px-2 text-base font-semibold [overflow-wrap:anywhere] text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                          Ver tudo em {p.nome}
                        </Link>
                      </li>
                      {p.filhas.map((f) => (
                        <li key={f.id}>
                          <Link
                            prefetch={false}
                            href={linkCanonico([p, f])}
                            className="flex min-h-toque items-center gap-1 rounded-campo px-2 text-base leading-tight hover:bg-fundo focus-visible:outline-3 focus-visible:outline-laranja-escuro"
                          >
                            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{f.nome}</span>
                            <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {p.filhas.length === 0 && (
                  <Link
                    prefetch={false}
                    href={linkCategoria(p.slug)}
                    className="flex min-h-toque items-center gap-1 rounded-campo px-2 py-1 text-base leading-tight font-semibold text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:outline-laranja-escuro sm:gap-2 sm:px-3"
                  >
                    <CirculoCategoria nome={p.icone} className="size-8!" />
                    <h2 id={`cat-${p.slug}`} className="min-w-0 flex-auto break-words">{p.nome}</h2>
                    <ChevronRight className="size-3.5 shrink-0 text-laranja-escuro" aria-hidden />
                  </Link>
                )}
              </section>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
