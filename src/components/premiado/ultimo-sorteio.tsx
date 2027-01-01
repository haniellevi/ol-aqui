/* eslint-disable @next/next/no-img-element -- foto do ganhador no Storage; img simples é leve no 3G */
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { ResumoPremiado } from "@/lib/dados/premiado";
import { diaDoMes, osMaisProximos } from "@/lib/premiado/regras";

/** Linha que abre o que está recolhido nos cartões do programa. */
export const resumoRecolhido = "flex min-h-toque w-fit max-w-full cursor-pointer items-center gap-1 text-sm font-semibold text-laranja-escuro hover:underline focus-visible:outline-3 focus-visible:outline-laranja-escuro";

/** Resultado do período que acabou de fechar na região. */
export function UltimoSorteio({ ultimo }: { ultimo: NonNullable<ResumoPremiado["ultimo"]> }) {
  const { numeroLoteria, numeroGanhador, nome, cidade, foto, extracaoEm, vizinhos } = ultimo;
  return (
    <section aria-labelledby="titulo-sorteio" className="flex min-w-0 flex-col gap-1 rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere] md:p-4">
      <h2 id="titulo-sorteio" className="text-lg font-semibold text-beringela">Último sorteio</h2>
      <p className="text-sm text-texto-suave">
        Resultado da Loteria Federal de {diaDoMes(extracaoEm)}: <strong className="text-texto tabular-nums">{numeroLoteria}</strong>
      </p>
      {numeroGanhador ? (
        <div className="flex flex-wrap items-center gap-3">
          {foto && <img src={foto} alt={nome ? `Foto de ${nome}` : "Foto de quem ganhou"} width={64} height={64} loading="lazy" className="size-16 shrink-0 rounded-card object-cover" />}
          <p className="min-w-0 flex-1 basis-40 text-base">
            {nome ? `${nome}${cidade ? `, de ${cidade},` : ""} ganhou com o número ` : "O número "}
            <strong className="text-beringela tabular-nums">{numeroGanhador}</strong>
            {nome ? "." : " ganhou."}
          </p>
        </div>
      ) : <p className="text-base">Ninguém tinha número valendo neste sorteio.</p>}
      {vizinhos.length > 0 && (
        <details className="group">
          <summary className={resumoRecolhido}>
            <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
            <span>{`Ver ${osMaisProximos(vizinhos.length)}`}</span>
          </summary>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {vizinhos.map((n) => <li key={n} className="text-base font-semibold text-beringela tabular-nums">{n}</li>)}
          </ul>
        </details>
      )}
    </section>
  );
}

/** Lista fechada sem resultado confirmado. `children`: os números da pessoa nela. */
export function EsperandoResultado({ fechouEm, children }: { fechouEm: string; children?: ReactNode }) {
  return (
    <section aria-label="Lista esperando a confirmação do resultado" className="flex min-w-0 flex-col gap-1 rounded-card border border-borda bg-cartao p-3 md:p-4">
      <p className="text-base">A lista que fechou em {diaDoMes(fechouEm)} está esperando a confirmação do resultado.</p>
      {children}
    </section>
  );
}
