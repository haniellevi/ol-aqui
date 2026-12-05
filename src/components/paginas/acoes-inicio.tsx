import { Info, Plus, Radar } from "lucide-react";
import { Botao, classesBotao } from "@/components/ui/botao";
import { LINK_RADAR, linkPedirRadar } from "@/lib/rotas";

// Um laranja por tela (DESIGN.md, "Um Laranja" e "Pergunta do Início"). No celular o laranja é este botão
// (o "+ Anunciar" da barra de baixo fica sem laranja); do tablet para cima o laranja é o atalho do cabeçalho
// e este vira secundário. São dois botões oficiais, um por largura: o escondido fica com `display: none`,
// fora da tela, do teclado e do leitor de tela.
export function CriarAnuncioInicio() {
  return (
    <>
      <Botao href="/anunciar" tamanho="toque" className="shrink-0 whitespace-nowrap max-sm:px-2! md:hidden">
        <Plus className="hidden size-4 shrink-0 sm:block" aria-hidden />
        Criar anúncio
      </Botao>
      <Botao href="/anunciar" variante="secundario" tamanho="toque" className="hidden shrink-0 whitespace-nowrap md:inline-flex">
        <Plus className="size-4 shrink-0" aria-hidden />
        Criar anúncio
      </Botao>
    </>
  );
}

export function RadarInicio({ titulo, texto, botao }: { titulo: string; texto: string; botao: string }) {
  return (
    <section aria-label="Radar" className="relative min-w-0">
      <div className="pr-13">
        <Botao href={linkPedirRadar()} variante="secundario" tamanho="toque" icone={<Radar />}
          className="w-full bg-beringela px-2 text-white hover:bg-beringela/90">
          {botao}
        </Botao>
      </div>
      <details className="group">
        <summary aria-label="Como funciona o Radar" title="Como funciona o Radar"
          className={classesBotao("secundario", false, "absolute top-0 right-0 cursor-pointer list-none px-0 group-open:bg-selecao [&::-webkit-details-marker]:hidden", "toque")}>
          <Info className="size-5" aria-hidden />
        </summary>
        <div className="mt-2 flex flex-col gap-1 rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere]">
          <h2 id="titulo-radar-inicio" className="text-lg font-semibold text-beringela">{titulo}</h2>
          <p className="text-base text-texto-suave">{texto}</p>
          <Botao href={`${LINK_RADAR}?como-funciona=1`} variante="texto" tamanho="toque" className="self-start px-0">
            Ver detalhes do Radar
          </Botao>
        </div>
      </details>
    </section>
  );
}
