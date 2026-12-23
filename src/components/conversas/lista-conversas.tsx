import Link from "next/link";
import { ChevronRight, Store, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { tempoRelativo } from "@/lib/formato";
import { dataHoraCurta } from "@/components/radar/util";
import { linkConversa } from "@/lib/rotas";
import type { ResumoConversa } from "@/lib/tipos-conversas";

export function ListaConversas({ conversas }: { conversas: ResumoConversa[] }) {
  return <ul aria-label="Conversas" className="@container flex min-w-0 flex-col overflow-hidden rounded-card border border-borda bg-cartao">
    {conversas.map((c) => {
      const nova = c.nao_lidas > 0;
      const Icone = c.papel === "cliente" ? Store : UserRound;
      return <li key={c.id} className="border-b border-borda last:border-b-0">
        <Link href={linkConversa(c.id)} prefetch={false}
          className={`flex min-h-toque w-full items-center gap-2 px-3 py-1 @max-3xs:flex-wrap @max-3xs:gap-1 @max-3xs:px-1.5 md:py-2 text-left hover:bg-fundo focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro ${nova ? "bg-selecao/40" : ""}`}>
          <span className="hidden size-8 shrink-0 place-items-center rounded-full bg-fundo text-beringela @2xs:grid"><Icone className="size-4" aria-hidden /></span>
          <span className="min-w-0 flex-1 @max-3xs:contents">
            <span className="flex flex-wrap items-baseline gap-x-2 @max-3xs:w-full">
              <span className={`min-w-0 flex-1 basis-20 text-base [overflow-wrap:anywhere] @max-3xs:basis-full ${nova ? "font-semibold text-beringela" : ""}`}>
                {c.outro_nome}
                <span className="sr-only">{c.papel === "cliente" ? " (loja)" : " (cliente)"}</span>
              </span>
              <time className="text-legenda text-texto-suave tabular-nums" dateTime={c.ultima_em} title={dataHoraCurta(c.ultima_em)}>{tempoRelativo(c.ultima_em)}</time>
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 @max-3xs:flex-1">
              {c.ultima_texto && <span className="line-clamp-1 min-w-0 flex-1 basis-20 text-sm [overflow-wrap:anywhere] text-texto-suave">{c.ultima_texto}</span>}
              {nova && <Badge variant="solid">{c.nao_lidas === 1 ? "1 nova" : `${c.nao_lidas} novas`}</Badge>}
              {c.bloqueada && <Badge variant="outline">Bloqueada</Badge>}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
        </Link>
      </li>;
    })}
  </ul>;
}
