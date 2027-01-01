/* eslint-disable @next/next/no-img-element -- foto do ganhador no Storage; img simples é leve no 3G */
import type { ResumoPremiado } from "@/lib/dados/premiado";
import { diaDoMes } from "@/lib/premiado/regras";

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
      ) : <p className="text-base">Ninguém participou deste sorteio.</p>}
      {vizinhos.length > 0 && <p className="text-sm text-texto-suave">Números mais próximos: <span className="tabular-nums">{vizinhos.join(", ")}</span></p>}
    </section>
  );
}
