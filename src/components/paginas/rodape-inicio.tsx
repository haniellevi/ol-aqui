import Image from "next/image";
import { marca } from "@/lib/marca";
import Link from "next/link";
import { LINK_AJUDA, LINK_PLANOS, LINK_PREMIADO, LINK_PRIVACIDADE, LINK_TERMOS } from "@/lib/rotas";

// Rodapé do Início: marca com a frase (docs/MARCA.md) e os textos de ajuda.
// O acesso às lojas fica na seção de lojas (um único link "/lojas" na página).

const LINKS = [
  { href: LINK_AJUDA, texto: "Ajuda e segurança", destaque: true },
  { href: LINK_PLANOS, texto: "Planos", destaque: false },
  { href: LINK_TERMOS, texto: "Termos de uso", destaque: false },
  { href: LINK_PRIVACIDADE, texto: "Privacidade", destaque: false },
];

const PREMIADO = { href: LINK_PREMIADO, texto: "Mercado Premiado", destaque: false };

/** `premiado`: o programa está ligado na região vista. Sem ele, nenhum link leva à página. */
export function RodapeInicio({ premiado = false }: { premiado?: boolean }) {
  return (
    <footer className="@container flex flex-col gap-3 border-t border-borda pt-4 max-md:order-last md:flex-row md:items-start md:justify-between">
      <div className="flex flex-col gap-1">
        <Image src={marca.horizontal} alt="Mercado da Região" width={179} height={36} className="h-8 w-auto self-start" />
        <p className="text-base text-texto-suave">aqui o seu anúncio aparece.</p>
      </div>
      <nav aria-label="Ajuda e textos" className="grid gap-x-4 text-base md:flex md:gap-x-6 @3xs:grid-cols-2">
        {(premiado ? [...LINKS, PREMIADO] : LINKS).map((l) => (
          <Link
            key={l.href}
            prefetch={false}
            href={l.href}
            className={`inline-flex min-h-toque min-w-toque items-center underline-offset-4 hover:underline ${l.destaque ? "font-semibold text-laranja-escuro" : "text-texto-suave"}`}
          >
            {l.texto}
          </Link>
        ))}
      </nav>
    </footer>
  );
}
