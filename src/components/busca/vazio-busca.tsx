import { AbrirRadarAssistido } from "@/components/assistente/retomar";
import { Radar } from "lucide-react";
import { Vazio } from "@/components/ui/vazio";
import { Botao } from "@/components/ui/botao";
import { BotaoAbrirAki } from "@/components/aki/botao-abrir-aki";
import { linkPedirRadar, type FiltrosPedido } from "@/lib/rotas";

// Busca sem resultado: nunca beco sem saída (USABILIDADE.md, regra 10).
// Oferece o Radar já preenchido com o que a pessoa procurou e a Lia (quando disponível).
export function VazioBusca({
  dono,
  termo,
  lugar,
  filtros,
  limparHref,
  outrasHref = "/categorias",
}: {
  dono?: string | null;
  termo?: string | null;
  lugar?: string;
  filtros?: FiltrosPedido;
  /** Link para tirar os filtros (só quando há filtro ligado). */
  limparHref?: string | null;
  outrasHref?: string;
}) {
  const t = (termo ?? "").trim();
  const pedido = linkPedirRadar(t, filtros);
  return (
    <Vazio
      className="gap-2 p-3 md:gap-3 md:p-4"
      titulo={t ? `Nenhum resultado para “${t}”` : `Nenhum anúncio em ${lugar || "sua região"}`}
      texto="Peça no Radar para receber propostas das lojas."
    >
      {dono === undefined ? (
        <Botao href={pedido} tamanho="acao" larguraTotal icone={<Radar />}>Pedir no Radar</Botao>
      ) : <AbrirRadarAssistido busca={{ ...filtros, q: t }} dono={dono} texto="Pedir no Radar" tamanho="acao" />}
      <div className="grid w-full max-w-xs grid-cols-1 gap-2 @2xs/comprador:has-[button]:grid-cols-2">
        <BotaoAbrirAki tamanho="toque" pedido={{ texto: t ? `Procuro ${t}` : "" }}>Fale com a Lia</BotaoAbrirAki>
        <Botao href={limparHref || outrasHref} variante="secundario" tamanho="toque" larguraTotal>
          {limparHref ? "Tirar filtros" : "Ver categorias"}
        </Botao>
      </div>
    </Vazio>
  );
}
