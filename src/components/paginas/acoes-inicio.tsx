import { Info, Plus, Radar } from "lucide-react";
import { Botao, classesBotao } from "@/components/ui/botao";
import { LINK_RADAR, linkPedirRadar } from "@/lib/rotas";

export function CriarAnuncioInicio() {
  return (
    <Botao href="/anunciar" tamanho="acao" className="criar-inicio max-sm:px-2">
      <Plus className="hidden size-4 shrink-0 sm:block" aria-hidden />
      Criar anúncio
    </Botao>
  );
}

export function RadarInicio({ titulo, texto, botao, noVazio = false }: { titulo: string; texto: string; botao: string; noVazio?: boolean }) {
  return (
    <section aria-label="Radar" className={noVazio ? "w-full" : "relative min-w-0 lg:rounded-card lg:bg-beringela lg:p-4 lg:text-white"}>
      {!noVazio && <>
        <h2 className="mb-2 hidden text-lg font-semibold lg:block">{titulo}</h2>
        <p className="mb-4 hidden text-base lg:block">{texto}</p>
      </>}
      <div className="@container relative">
        <div className="@max-[12rem]:mb-2 @min-[12rem]:pr-13">
          <Botao href={linkPedirRadar()} variante="secundario" tamanho="toque" icone={<Radar />}
            className={`w-full flex-nowrap bg-beringela px-2 text-white hover:bg-beringela/90 ${noVazio ? "" : "lg:bg-cartao lg:text-beringela lg:hover:bg-selecao"}`}>
            {botao}
          </Botao>
        </div>
        <details className="group">
          <summary aria-label="Como funciona o Radar" title="Como funciona o Radar"
            className={classesBotao("secundario", false, "top-0 right-0 cursor-pointer list-none flex-nowrap px-0 group-open:bg-selecao @max-[12rem]:w-full @min-[12rem]:absolute [&::-webkit-details-marker]:hidden", "toque")}>
            <Info className="size-5" aria-hidden />
            <span className="@min-[12rem]:hidden">Como funciona</span>
          </summary>
          <div className="mt-2 flex flex-col gap-1 rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere] lg:items-center lg:p-1">
            <h2 className={`text-lg font-semibold text-beringela ${noVazio ? "" : "lg:hidden"}`}>{titulo}</h2>
            {!noVazio && <p className="text-base text-texto-suave lg:hidden">{texto}</p>}
            <Botao href={`${LINK_RADAR}?como-funciona=1`} variante="texto" tamanho="toque" className="self-start px-0">
              Ver detalhes do Radar
            </Botao>
          </div>
        </details>
      </div>
    </section>
  );
}
