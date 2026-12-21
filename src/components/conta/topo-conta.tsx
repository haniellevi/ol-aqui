import type { ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { AtalhoLiaMovel } from "@/components/aki/botao-abrir-aki";
import { LINK_MINHA_LOJA } from "@/lib/rotas";

// No modo compacto, voltar e título dividem a primeira linha.
export function TopoConta({
  titulo,
  texto,
  voltar = "/minha-conta",
  textoVoltar = "Minha conta",
  compacto = false,
  comLia = voltar === LINK_MINHA_LOJA,
  acao,
  children,
}: {
  titulo: string;
  texto?: ReactNode;
  /** Para onde o "Voltar" leva (padrão: Minha conta). */
  voltar?: string | null;
  textoVoltar?: string;
  compacto?: boolean;
  comLia?: boolean;
  acao?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className={compacto ? "flex min-w-0 flex-wrap items-center gap-2" : "flex flex-col gap-1"}>
      {voltar && (
        <div className={comLia ? "flex flex-wrap items-center justify-between gap-x-2 md:contents" : "contents"}>
          <a
            href={voltar}
            className={`inline-flex min-h-toque w-fit items-center gap-1 rounded-campo px-2 text-rotulo font-semibold text-texto-suave hover:text-texto focus-visible:outline-3 focus-visible:outline-laranja-escuro ${compacto ? "min-w-toque shrink-0 justify-center" : "-ml-2"}`}
          >
            <ChevronLeft className="size-5" aria-hidden />
            <span className={compacto ? "sr-only" : undefined}>{textoVoltar}</span>
          </a>
          {comLia && <AtalhoLiaMovel />}
        </div>
      )}
      <div className={compacto ? "flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2 @max-2xs/conta:basis-full" : acao ? "flex flex-wrap items-center justify-between gap-x-3 gap-y-2" : undefined}>
        <div className={acao ? "min-w-0 flex-1 basis-28" : undefined}>
          <h1 className="text-titulo font-semibold text-balance [overflow-wrap:anywhere] text-beringela">{titulo}</h1>
          {texto && <p className="max-w-[65ch] text-sm text-pretty text-texto-suave">{texto}</p>}
        </div>
        {acao}
      </div>
      {compacto && children ? <div className="w-full min-w-0">{children}</div> : children}
    </header>
  );
}

/** Contêiner padrão das telas da conta (celular primeiro, 16px de margem). */
export function PaginaConta({ children, larga = false, compacta = false }: { children: ReactNode; larga?: boolean; compacta?: boolean }) {
  return (
    <main className={`@container/conta mx-auto flex w-full ${larga ? "max-w-5xl" : "max-w-xl"} flex-col gap-2 px-4 ${compacta ? "py-1" : "py-2"} md:gap-4 md:py-5`}>{children}</main>
  );
}
