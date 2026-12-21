import { formatarNome } from "@/lib/formatar-nome";
import Link from "next/link";
import { ChevronRight, Hourglass, MessageCircle, Radar, ShieldAlert, Star } from "lucide-react";
import { preco, tempoRelativo } from "@/lib/formato";
import { linkMeuPedidoRadar, linkPedidoRadarLoja } from "@/lib/rotas";
import { Vazio } from "@/components/ui/vazio";
import { Botao } from "@/components/ui/botao";
import type { MeuPedidoRadar, MinhaPropostaRadar } from "@/lib/tipos-radar";
import { CLASSE_TOM, dataHoraCurta, resumoPropostas, rotuloSituacao } from "./util";
import { Badge } from "@/components/ui/badge";
import { SeloVisibilidade } from "./selo-visibilidade";

const CARTAO =
  "flex min-h-toque items-center gap-2 rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere] hover:bg-selecao @max-3xs:gap-1 @max-3xs:px-1.5 " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro";

// Aba "Meus pedidos": cada pedido com a situação, as propostas e o prazo.
export function ListaMeusPedidos({ pedidos, linkPedir, arquivados = false }: {
  pedidos: MeuPedidoRadar[];
  linkPedir: string;
  arquivados?: boolean;
}) {
  if (pedidos.length === 0) {
    return (
      <Vazio
        className="gap-2 p-3"
        icone={<Radar />}
        titulo={arquivados ? "Nenhum pedido arquivado" : "Nenhum pedido nesta lista"}
        texto={arquivados ? "Seus pedidos arquivados e as ofertas recebidas ficam aqui." : "Peça ofertas às lojas da região."}
      >
        {!arquivados && <Botao href={linkPedir} tamanho="acao" larguraTotal>Pedir no Radar</Botao>}
      </Vazio>
    );
  }
  return (
    <ul className="@container flex flex-col gap-2 md:gap-3">
      {pedidos.map((p) => {
        const s = rotuloSituacao(p.situacao, p.fechado_motivo);
        return (
          <li key={p.id}>
            <Link prefetch={false} href={linkMeuPedidoRadar(p.id)} className={CARTAO}>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-1">
                  <Badge variant={CLASSE_TOM[s.tom]}>{s.texto}</Badge>
                  <SeloVisibilidade visibilidade={p.visibilidade} />
                </span>
                <span className="text-base font-semibold break-words">{formatarNome(p.titulo)}</span>
                <span className={p.total_propostas === 0 || p.menor_preco_centavos == null ? "text-sm text-texto-suave" : "text-lg font-bold text-beringela tabular-nums"}>
                  {p.total_propostas === 0 && p.situacao !== "aberto" ? "Sem propostas" : resumoPropostas(p.total_propostas, p.menor_preco_centavos)}
                </span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-legenda text-texto-suave">
                  {p.modo_contato === "propostas_prazo" && p.propostas_ate && p.situacao === "aberto" ? (
                    <span className="inline-flex items-center gap-1">
                      <Hourglass className="size-4 shrink-0" aria-hidden />
                      Propostas até {dataHoraCurta(p.propostas_ate)}
                    </span>
                  ) : p.modo_contato === "whatsapp_direto" && p.situacao === "aberto" ? (
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="size-4 shrink-0" aria-hidden />
                      Lojas chamam no WhatsApp
                    </span>
                  ) : null}
                  <span>
                    {p.area_texto ?? p.cidade} · {tempoRelativo(p.criado_em)}
                  </span>
                </span>
              </div>
              <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Aba "Minhas propostas" (loja): o que mandou, se foi escolhida e se a equipe tirou.
export function ListaMinhasPropostas({ propostas }: { propostas: MinhaPropostaRadar[] }) {
  if (propostas.length === 0) {
    return (
      <Vazio className="gap-2 p-3" icone={<Radar />} titulo="Nenhuma proposta ainda" texto="Veja o que os compradores da região procuram.">
        <Botao href="/radar?aba=regiao" tamanho="acao" larguraTotal>
          Ver pedidos na região
        </Botao>
      </Vazio>
    );
  }
  return (
    <ul className="@container flex flex-col gap-2 md:gap-3">
      {propostas.map((p) => (
        <li key={p.id}>
          <Link prefetch={false} href={linkPedidoRadarLoja(p.pedido_id)} className={CARTAO}>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {p.status === "retirada" ? <Badge variant="secondary">Proposta retirada</Badge> : p.status === "oculta" ? (
                <Badge variant="destructive" className="whitespace-normal">
                  <ShieldAlert aria-hidden />
                  Tirada pela equipe{p.moderado_motivo ? `: ${p.moderado_motivo}` : ""}
                </Badge>
              ) : p.escolhida ? (
                <Badge variant="success" className="whitespace-normal">
                  <Star aria-hidden />
                  O comprador escolheu sua proposta
                </Badge>
              ) : (
                <Badge variant={CLASSE_TOM[p.situacao === "aberto" ? "ok" : "neutro"]}>
                  {p.situacao === "aberto" ? "Pedido no ar" : p.situacao === "prazo_acabou" ? "Prazo acabou" : "Pedido encerrado"}
                </Badge>
              )}
              <span className="text-base font-semibold break-words">{formatarNome(p.pedido_titulo)}</span>
              <span className="text-lg font-bold text-beringela tabular-nums"><span className="sr-only">Sua oferta: </span>{p.preco_centavos != null ? preco(p.preco_centavos) : "Preço a combinar"}</span>
              <span className="text-legenda text-texto-suave">
                {p.pedido_cidade} · enviada {tempoRelativo(p.criado_em)}
              </span>
            </div>
            <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
