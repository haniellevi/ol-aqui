"use client";

import { useEffect, useState } from "react";
import { ControlesDestaques } from "@/components/destaques/controles-destaques";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import { lerVistos, limparVistos, type AnuncioVisto } from "@/lib/vistos";

// Faixa "Você viu há pouco": lê os anúncios abertos neste aparelho. Lista vazia = faixa some.
export function VistosRecentemente({ voltarHref, regiaoId, cidade }: { voltarHref?: string; regiaoId?: string; cidade: string | null }) {
  const [historico, setVistos] = useState<AnuncioVisto[]>([]);
  useEffect(() => setVistos(lerVistos()), []);
  const vistos = historico.filter((a) => a.microrregiao_id === regiaoId && (!cidade || a.cidade === cidade));
  if (vistos.length === 0) return null;

  return (
    <section id="vistos" aria-labelledby="titulo-vistos" className="flex scroll-mt-20 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-vistos" className="text-base font-semibold md:text-lg">Vistos há pouco</h2>
        {vistos.length > 2 && <ControlesDestaques vistos />}
        <button
          type="button"
          onClick={() => { limparVistos(); setVistos([]); }}
          className="inline-flex min-h-controle items-center rounded-campo px-2 text-sm font-semibold text-laranja-escuro hover:underline focus-visible:outline-3 focus-visible:outline-laranja-escuro"
        >
          Limpar
        </button>
      </div>
      <ul id="trilho-vistos" className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 md:gap-3">
        {vistos.map((a) => (
          <li key={a.id} className="flex w-2/5 shrink-0 snap-start md:w-44">
            <div className="flex w-full flex-col [&>article]:flex-1">
              <CardAnuncio anuncio={a} voltarHref={voltarHref} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
