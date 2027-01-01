import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export const listaRevisao = "grid rounded-card border border-borda bg-cartao empty:hidden lg:grid-cols-2";

// A linha inteira abre a revisão. Ações ficam fora do alvo de abertura.
export function ItemRevisao({ tipo, titulo, foto, valor, resumo, abrir = "Revisar", children }: {
  tipo: "anúncio" | "pedido" | "denúncia" | "proposta" | "indicação";
  titulo: string;
  foto?: string | null;
  valor?: string;
  resumo: ReactNode;
  /** Palavra do lado direito. Item já decidido não se revisa: "Ver". */
  abrir?: string;
  children: ReactNode;
}) {
  return (
    <li className="min-w-0 border-b border-borda py-1 last:border-b-0 lg:odd:border-r lg:odd:last:col-span-2 lg:odd:last:border-r-0 lg:odd:[&:nth-last-child(2)]:border-b-0">
      <details className="group/item @container/revisao">
        <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo px-3 py-1 hover:bg-fundo @max-2xs/revisao:flex-col @max-2xs/revisao:items-stretch @max-3xs/revisao:px-1 [&::-webkit-details-marker]:hidden">
          {foto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt={`Foto de ${titulo}`} loading="lazy" className="aspect-4/3 w-16 shrink-0 rounded-campo object-cover" />
          )}
          <span className="flex min-w-0 flex-1 flex-col text-legenda text-texto-suave tabular-nums">
            <span className="text-base font-semibold text-beringela">{titulo}</span>
            {valor && <span className="text-lg font-bold text-beringela">{valor}</span>}
            {resumo}
          </span>
          <span className="inline-flex shrink-0 items-center text-legenda font-semibold text-laranja-escuro">
            {abrir}<span className="sr-only"> {tipo}</span>
            <ChevronDown aria-hidden className="size-4 group-open/item:rotate-180" />
          </span>
        </summary>
        <div className="space-y-2 px-3 pt-2 pb-2">{children}</div>
      </details>
    </li>
  );
}
