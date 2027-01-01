import Link from "next/link";
import { ChevronRight, Ticket } from "lucide-react";
import type { MeusNumeros, ResumoPremiado } from "@/lib/dados/premiado";
import { PAGINA_PUBLICA_PRONTA, quandoFecha, quantosNumeros } from "@/lib/premiado/regras";
import { LINK_NUMEROS, LINK_PREMIADO } from "@/lib/rotas";

/** Faixa do Início (DESIGN.md, seção 9). Com conta, passe `conta`; visitante, `resumo`. Sem o que mostrar, nada. */
export function FaixaPremiado({ conta, resumo, agora }: { conta?: MeusNumeros | null; resumo?: ResumoPremiado | null; agora?: Date }) {
  let href = LINK_NUMEROS, texto: string;
  if (conta?.ligado && conta.fechaEm) {
    if (conta.situacao === "nao_participa") return null;
    const convite = conta.situacao === "pode" ? "Pegue seu número da sorte" : "Ganhe números da sorte";
    texto = `${conta.total > 0 ? `${quantosNumeros(conta.total)} da sorte` : convite} · ${quandoFecha(conta.fechaEm, agora)}`;
  } else if (resumo?.ligado && PAGINA_PUBLICA_PRONTA) {
    href = LINK_PREMIADO;
    texto = resumo.premio ? `Ganhe números e concorra a ${resumo.premio.titulo}` : "Participe do Mercado Premiado";
  } else return null;
  return (
    <Link href={href} prefetch={false} className="block bg-selecao text-beringela hover:underline focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro">
      <span className="mx-auto flex min-h-toque w-full max-w-6xl items-center gap-2 px-3 py-0.5 text-sm font-semibold sm:px-4">
        <Ticket className="size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1 text-balance [overflow-wrap:anywhere] tabular-nums">{texto}</span>
        <ChevronRight className="size-4 shrink-0" aria-hidden />
      </span>
    </Link>
  );
}
