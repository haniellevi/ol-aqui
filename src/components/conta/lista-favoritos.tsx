import { PackageX, Radar } from "lucide-react";
import { formatarNome } from "@/lib/formatar-nome";
import type { Favorito } from "@/lib/dados/favoritos";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import { BotaoRemoverFavorito } from "./botao-remover-favorito";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";

const data = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });

export function ListaFavoritos({ itens, radar, voltarHref }: { itens: Favorito[]; radar: boolean; voltarHref: string }) {
  return <div className="@container">
    <ul aria-label="Anúncios salvos" className="grid gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 @2xs:max-sm:grid-cols-2">
      {itens.map((f, indice) => {
        const titulo = formatarNome(f.anuncio?.titulo) || `Anúncio indisponível ${indice + 1}`;
        const remover = <BotaoRemoverFavorito anuncioId={f.id} titulo={titulo} ativo={f.situacao === "ativo"} voltarHref={voltarHref} />;
        return <li key={f.id} className="relative flex min-w-0 flex-col rounded-card border border-borda bg-cartao [&>article]:flex-1 [&>article]:border-0 [&>article]:shadow-none">
          {f.anuncio ? (
            <CardAnuncio anuncio={f.anuncio} prioridade={indice < 2} voltarHref={voltarHref} acao={remover} />
          ) : (
            <div className="flex flex-1 flex-col gap-1 px-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <PackageX className="size-6 text-texto-suave" aria-hidden />
                {remover}
              </div>
              <h2 className="text-base font-semibold [overflow-wrap:anywhere]">Anúncio indisponível</h2>
              <p className="text-sm text-texto-suave">{radar ? "Peça algo parecido no Radar." : "Você pode removê-lo da lista."}</p>
            </div>
          )}
          {f.situacao === "vendido" && <Badge variant="solid" className="pointer-events-none absolute top-3 left-2">Vendido</Badge>}
          <p className="px-2 pb-2 text-legenda [overflow-wrap:anywhere] text-texto-suave">Salvo em <time className="tabular-nums" dateTime={f.salvoEm}>{data.format(new Date(f.salvoEm))}</time></p>
          {radar && <Botao href={f.radar} tamanho="toque" className="w-full gap-1 rounded-t-none border-t-borda px-1" variante="texto" icone={<Radar />}
            aria-label={f.anuncio ? `Pedir no Radar algo parecido com ${titulo}` : "Pedir no Radar"}>Pedir no Radar</Botao>}
        </li>;
      })}
    </ul>
  </div>;
}
