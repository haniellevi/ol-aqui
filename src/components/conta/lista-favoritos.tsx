"use client";

import { formatarNome } from "@/lib/formatar-nome";
import { useState } from "react";
import { PackageX, Radar } from "lucide-react";
import type { Favorito } from "@/lib/dados/favoritos";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import { BotaoRemoverFavorito } from "./botao-remover-favorito";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";

/** radar: mostra "Estou procurando…" (vitrine nova ligada). */
export function ListaFavoritos({ itens, radar = false }: { itens: Favorito[]; radar?: boolean }) {
  const [removido, setRemovido] = useState<string | null>(null);
  return <div className="@container flex flex-col gap-2">
    <p role="status" className={removido ? "rounded-campo bg-sucesso-fundo p-3 text-sm font-semibold [overflow-wrap:anywhere] text-verde-escuro" : "sr-only"}>
      {removido && `${removido} foi removido dos favoritos.`}
    </p>
    <ul aria-label="Anúncios salvos" className="grid items-stretch gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 @2xs:max-sm:grid-cols-2">
      {itens.map((f, indice) => {
        const titulo = formatarNome(f.anuncio?.titulo) || `Anúncio indisponível ${indice + 1}`;
        return <li key={f.id} className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao pb-2 [&>article]:flex-1 [&>article]:border-0 [&>article]:shadow-none">
          {f.anuncio ? <CardAnuncio anuncio={f.anuncio} prioridade={indice < 2} /> :
            <div className="flex flex-1 flex-col gap-2 px-2 pt-3">
              <PackageX className="size-8 text-texto-suave" aria-hidden />
              <h2 className="text-base font-semibold [overflow-wrap:anywhere]">Anúncio indisponível</h2>
              <p className="text-sm text-texto-suave">{radar ? "Peça parecido no Radar para receber ofertas." : "Você pode removê-lo da lista."}</p>
            </div>}
          <div className="flex items-center justify-between gap-2 px-2">
            <div className="flex min-w-0 flex-col items-start gap-1">
              {f.situacao !== "ativo" && <Badge variant="secondary">{f.situacao === "vendido" ? "Vendido" : "Fora do ar"}</Badge>}
              <p className="text-legenda [overflow-wrap:anywhere] text-texto-suave">Salvo em <time className="tabular-nums" dateTime={f.salvoEm}>{new Date(f.salvoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time></p>
            </div>
            <BotaoRemoverFavorito anuncioId={f.id} titulo={titulo} onRemovido={() => setRemovido(titulo)} />
          </div>
          {radar && <div className="px-2"><Botao href={f.radar} tamanho="toque" className="w-full px-1" variante={f.situacao === "ativo" ? "texto" : "secundario"} icone={<Radar />}
            aria-label={f.anuncio ? `Estou procurando algo parecido com ${titulo}` : "Estou procurando algo parecido"}>Estou procurando…</Botao></div>}
        </li>;
      })}
    </ul>
  </div>;
}
