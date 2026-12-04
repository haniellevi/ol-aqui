import Image from "next/image";
import Link from "next/link";
import { House, Plus, Radar, Search, UserRound, type LucideIcon } from "lucide-react";

// Navegação com os cinco destinos, em três arranjos (um por tamanho de tela):
// celular = barra de baixo; tablet = faixa no topo; computador = coluna à esquerda. Nunca menu escondido.
// Item atual marcado por peso e traço embaixo (não só cor). Anunciar fica sem laranja: o laranja é do pedido.

type Item = { href: string; rotulo: string; Icone: LucideIcon; atual?: boolean };

const ITENS: Item[] = [
  { href: "/", rotulo: "Início", Icone: House, atual: true },
  { href: "/busca", rotulo: "Buscar", Icone: Search },
  { href: "/anunciar", rotulo: "Anunciar", Icone: Plus },
  { href: "/radar", rotulo: "Radar", Icone: Radar },
  { href: "/minha-conta", rotulo: "Conta", Icone: UserRound },
];

const FOCO = "focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro";

function Itens({ modo }: { modo: "baixo" | "topo" | "lateral" }) {
  return ITENS.map(({ href, rotulo, Icone, atual }) => {
    const base =
      modo === "baixo"
        ? "flex h-full w-full flex-col items-center justify-center gap-0.5 text-legenda"
        : modo === "topo"
          ? "flex h-11 items-center gap-2 rounded-campo px-3 text-base"
          : "flex h-11 items-center gap-3 rounded-campo px-3 text-base";
    const cor = atual ? "font-semibold text-beringela" : "font-normal text-texto-suave hover:text-beringela";
    const marca = atual && modo === "baixo" ? "underline decoration-2 underline-offset-4" : "";
    return (
      <li key={href} className={modo === "baixo" ? "flex" : undefined}>
        <Link href={href} aria-current={atual ? "page" : undefined} className={`${base} ${cor} ${marca} ${FOCO} relative transition-colors duration-150`}>
          <Icone className="size-5 shrink-0" strokeWidth={atual ? 2.5 : 2} aria-hidden />
          <span className={modo === "baixo" ? "leading-4" : undefined}>{rotulo}</span>
          {atual && modo === "lateral" && <span aria-hidden className="absolute inset-y-2 -left-3 w-1 rounded-campo bg-beringela" />}
        </Link>
      </li>
    );
  });
}

/** Barra de baixo (celular). Some a partir de 768 px. */
export function NavegacaoBaixo() {
  return (
    <nav aria-label="Navegação principal" className="olaki-material fixed inset-x-0 bottom-0 z-30 md:hidden">
      <ul className="mx-auto grid h-barra-nav max-w-lg grid-cols-5">
        <Itens modo="baixo" />
      </ul>
    </nav>
  );
}

/** Faixa do topo (tablet, de 768 a 1023 px). */
export function NavegacaoTopo() {
  return (
    <header className="hidden border-b border-borda bg-cartao md:block lg:hidden">
      <div className="flex items-center justify-between gap-4 px-6 py-2">
        <Link href="/" aria-label="Mercado da Região, início" className={`${FOCO} rounded-campo`}>
          <Image src="/logo/mercado-da-regiao-logo.svg" alt="Mercado da Região" width={677} height={176} className="h-8 w-auto" priority />
        </Link>
        <nav aria-label="Navegação principal">
          <ul className="flex items-center gap-1">
            <Itens modo="topo" />
          </ul>
        </nav>
      </div>
    </header>
  );
}

/** Coluna da esquerda (computador, a partir de 1024 px). Sempre visível. */
export function NavegacaoLateral() {
  return (
    <aside className="sticky top-0 hidden h-screen flex-col gap-6 border-r border-borda bg-cartao p-5 lg:flex">
      <Link href="/" aria-label="Mercado da Região, início" className={`${FOCO} rounded-campo`}>
        <Image src="/logo/mercado-da-regiao-logo.svg" alt="Mercado da Região" width={677} height={176} className="h-9 w-auto" priority />
      </Link>
      <nav aria-label="Navegação principal">
        <ul className="flex flex-col gap-1">
          <Itens modo="lateral" />
        </ul>
      </nav>
    </aside>
  );
}
