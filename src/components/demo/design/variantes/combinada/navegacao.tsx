import Image from "next/image";
import Link from "next/link";
import { House, Plus, Radar, Search, UserRound, type LucideIcon } from "lucide-react";

// Navegação da variante Combinada: os cinco destinos de hoje, com três arranjos (vem da Impeccable).
// Celular: barra de baixo. Tablet: linha no topo. Computador: coluna lateral sempre visível.
// O item ativo leva fundo `selecao`, texto beringela e peso 600 (vem da Tastemaker): não é só cor.
// Nenhum destino é laranja: o laranja da tela fica para "Pedir no Radar".

type Destino = { href: string; rotulo: string; Icone: LucideIcon; ativo: boolean };

const DESTINOS: Destino[] = [
  { href: "/", rotulo: "Início", Icone: House, ativo: true },
  { href: "/busca", rotulo: "Buscar", Icone: Search, ativo: false },
  { href: "/anunciar", rotulo: "Anunciar", Icone: Plus, ativo: false },
  { href: "/radar", rotulo: "Radar", Icone: Radar, ativo: false },
  { href: "/minha-conta", rotulo: "Conta", Icone: UserRound, ativo: false },
];

const FOCO = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro";
const ATIVO = "bg-selecao font-semibold text-beringela";
const PARADO = "text-texto-suave hover:text-beringela";

export function LogoMercado() {
  return (
    <Link href="/" className={`flex min-h-toque shrink-0 items-center rounded-campo ${FOCO}`}>
      <Image src="/logo/mercado-da-regiao-marca.svg" alt="Mercado da Região, início" width={677} height={136} className="h-8 w-auto" priority />
    </Link>
  );
}

export function Navegacao({ tipo }: { tipo: "barra" | "topo" | "lateral" }) {
  if (tipo === "barra") {
    return (
      <nav aria-label="Principal" className="olaki-material fixed inset-x-0 bottom-0 z-30 border-t border-borda bg-cartao md:hidden">
        <ul className="grid h-barra-nav grid-cols-5">
          {DESTINOS.map((d) => (
            <li key={d.href} className="flex">
              <Link
                href={d.href}
                aria-current={d.ativo ? "page" : undefined}
                className={`flex min-h-toque w-full flex-col items-center justify-center gap-0.5 text-legenda transition-colors ${FOCO} ${d.ativo ? ATIVO : PARADO}`}
              >
                <d.Icone className="size-5" aria-hidden />
                {d.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  if (tipo === "topo") {
    return (
      <nav aria-label="Principal" className="hidden md:block lg:hidden">
        <ul className="flex gap-1">
          {DESTINOS.map((d) => (
            <li key={d.href}>
              <Link
                href={d.href}
                aria-current={d.ativo ? "page" : undefined}
                className={`inline-flex min-h-toque items-center gap-2 rounded-campo px-2 text-base transition-colors ${FOCO} ${d.ativo ? ATIVO : PARADO}`}
              >
                <d.Icone className="size-5" aria-hidden />
                {d.rotulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    );
  }

  return (
    <nav
      aria-label="Principal"
      className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-56 lg:shrink-0 lg:flex-col lg:gap-6 lg:border-r lg:border-borda lg:bg-cartao lg:px-4 lg:py-6"
    >
      <div className="px-2">
        <LogoMercado />
      </div>
      <ul className="flex flex-col gap-1">
        {DESTINOS.map((d) => (
          <li key={d.href}>
            <Link
              href={d.href}
              aria-current={d.ativo ? "page" : undefined}
              className={`flex min-h-toque items-center gap-3 rounded-campo px-3 text-base transition-colors ${FOCO} ${d.ativo ? ATIVO : PARADO}`}
            >
              <d.Icone className="size-5" aria-hidden />
              {d.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
