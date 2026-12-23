import { formatarNome } from "@/lib/formatar-nome";
// components/radar/radar-de-negocios.tsx
// Radar de Negócios: a "lista quente" invertida do Mercado da Região.
// "Propor" abre a tela do pedido (/radar/[id]) com a folha de proposta: anúncio ou foto, preço e mensagem.
import { Vazio } from "@/components/ui/vazio";
import { Fragment } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, ChevronRight, Clock, Flame, Hourglass, Lock, MapPin, MapPinOff, Lightbulb, Radar, Send, ShieldCheck, Users } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import type { CategoriaComFilhas } from "@/lib/tipos";
import { SeloVisibilidade } from "./selo-visibilidade";
import type { Visibilidade } from "@/lib/tipos-radar";
import { CabecalhoRadar } from "./abas-radar";
import { AvisoVerificar } from "./aviso-verificar";
import { faixaPreco, dataHoraCurta } from "./util";
import { LINK_PLANOS, linkMeuPedidoRadar, linkPedidoRadarLoja, linkPedirRadar } from "@/lib/rotas";
import { Badge } from "@/components/ui/badge";
import { NativeSelect } from "@/components/ui/native-select";

export type PedidoRadar = {
  id: string;
  titulo: string;
  detalhes: string | null; // null quando o usuário não tem acesso
  cidade: string;
  urgencia: "normal" | "esta_semana" | "hoje";
  precoMaxCentavos: number | null;
  totalPropostas: number;
  maxPropostas: number;
  modoContato: "whatsapp_direto" | "propostas_prazo";
  propostasAte: string | null;
  criadoEm: string;
  compradorCertificado: boolean;
  compradorNome: string | null; // null quando bloqueado
  jaPropus: boolean;
  souComprador: boolean; // o pedido é meu (não proponho no meu próprio pedido)
  precoMinCentavos: number | null;
  categoriaNome: string | null;
  /** Onde vale ("Toda a região" ou as cidades) e quem vê. */
  areaTexto?: string | null;
  visibilidade?: Visibilidade | null;
  /** Atende o Radar e está na área do pedido (do banco). Sem o campo, vale o acesso ao Radar. */
  podeProporAqui?: boolean;
};

export type PlanoResumo = { codigo: string; nome: string; preco_centavos: number; periodo_dias?: number };

const reaisCentavos = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function tempoAtras(iso: string) {
  const min = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? "ontem" : `há ${d} dias`;
}

export function RadarDeNegocios({
  pedidos,
  temAcesso,
  propostasRestantes,
  emTeste,
  planos,
  abas,
  categorias,
  nicho,
  vende,
  textoBusca,
  pagina,
  anterior,
  proxima,
  linkVerificar = null,
}: {
  pedidos: PedidoRadar[];
  categorias: CategoriaComFilhas[];
  nicho: string;
  vende: boolean;
  textoBusca: string | null;
  pagina: number;
  anterior?: string;
  proxima?: string;
  temAcesso: boolean;
  propostasRestantes: number | null; // null = ilimitado
  emTeste: boolean;
  planos: PlanoResumo[];
  /** Abas da tela /radar (Meus pedidos, Pedidos na região, Minhas propostas). */
  abas?: ReactNode;
  /** Plano pago com Radar, mas loja sem o selo: link da verificação (no lugar de "Ver planos"). */
  linkVerificar?: string | null;
}) {
  const restantes = propostasRestantes;
  const podePropor = temAcesso && (restantes === null || restantes > 0);

  const avisoPlano = !temAcesso || restantes !== null ? <>
    {!temAcesso && (linkVerificar
      ? <AvisoVerificar href={linkVerificar} titulo="Para responder aos pedidos" />
      : <FaixaUpgrade planos={planos} titulo="Para responder aos pedidos" />)}
    {temAcesso && restantes !== null && (
      restantes > 0 ? (
        <p className="rounded-card bg-selecao p-3 text-sm text-beringela">
          Você ainda pode enviar <strong>{restantes}</strong> {restantes === 1 ? "oferta" : "ofertas"} {emTeste ? "durante o teste" : "neste mês"}.
        </p>
      ) : (
        <FaixaUpgrade planos={planos} titulo="Você atingiu o limite de novas ofertas do plano." />
      )
    )}
  </> : null;

  const semPedidos = pedidos.length === 0 && pagina === 1 && nicho === "todas";
  return (
    <main className="mx-auto max-w-5xl pb-3">
      <CabecalhoRadar abas={abas}>
        {!semPedidos && (
          <form action="/radar" method="get" className="@container flex flex-wrap items-center gap-2">
            <input type="hidden" name="aba" value="regiao" />
            {textoBusca && <input type="hidden" name="q" value={textoBusca} />}
            <NativeSelect aria-label="Filtrar por categoria" name="nicho" id="radar-nicho" defaultValue={nicho} key={nicho} className="@2xs:flex-1 [&>select]:min-h-toque!">
              <option value="todas">Todas as categorias</option>
              {vende && <option value="meu_nicho">Das minhas categorias</option>}
              <option value="sem_categoria">Sem categoria</option>
              {categorias.map((c) => c.filhas.length > 0 ? (
                <optgroup key={c.id} label={c.nome}>
                  <option value={c.id}>Todos em {c.nome}</option>
                  {c.filhas.map((filha) => <option key={filha.id} value={filha.id}>{filha.nome}</option>)}
                </optgroup>
              ) : (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </NativeSelect>
            <Botao type="submit" variante="secundario" tamanho="toque" className="px-3">Filtrar</Botao>
          </form>
        )}
        {nicho === "meu_nicho" && <p className="text-sm text-texto-suave">Pedidos nas categorias dos seus anúncios no ar.</p>}
      </CabecalhoRadar>

      {pedidos.length > 0 && (
        <p className="px-4 pt-2 text-sm text-texto-suave">
          {pedidos.length} {pedidos.length === 1 ? "pedido aberto nesta página" : "pedidos abertos nesta página"}
        </p>
      )}
      <ul className="grid grid-cols-1 items-start gap-2 px-4 pt-2 md:grid-cols-2 md:gap-3">
        {pedidos.map((p, indice) => (
          <Fragment key={p.id}>
            <li className="@container">
              <CartaoPedido pedido={p} temAcesso={temAcesso} podePropor={podePropor} linkVerificar={linkVerificar} />
            </li>
            {avisoPlano && indice === Math.min(1, pedidos.length - 1) && <li className="md:col-span-2">{avisoPlano}</li>}
          </Fragment>
        ))}
        {pedidos.length === 0 && (
          <li className="md:col-span-2">
            {pagina > 1 ? (
              <Vazio titulo="Esta página ficou sem pedidos." texto="Volte à página anterior para ver os pedidos mais recentes." />
            ) : nicho !== "todas" ? (
              <Vazio titulo="Nenhum pedido aberto nesta categoria.">
                <Botao href="/radar?aba=regiao" variante="secundario" className="max-w-full" tamanho="toque">Ver todas as categorias</Botao>
              </Vazio>
            ) : (
              <Vazio icone={<Radar />} titulo="Ainda não há pedidos abertos na região." texto="Quer comprar? Peça ofertas às lojas da região." className="gap-2 p-3">
                <div className="flex w-full flex-wrap gap-2">
                  <Botao href={linkPedirRadar(textoBusca)} tamanho="acao" className="max-w-full grow px-2">Pedir no Radar</Botao>
                  <Botao href="/busca" variante="secundario" tamanho="toque" className="max-w-full grow px-2">Buscar anúncios</Botao>
                </div>
              </Vazio>
            )}
          </li>
        )}
      </ul>
      {(anterior || proxima) && (
        <nav aria-label="Páginas dos pedidos" className="mt-2 flex flex-wrap items-center justify-center gap-2 px-4">
          {anterior && <Botao href={anterior} variante="secundario" tamanho="toque">Anterior</Botao>}
          <span className="text-base text-texto-suave">Página {pagina}</span>
          {proxima && <Botao href={proxima} variante="secundario" tamanho="toque">Próxima</Botao>}
        </nav>
      )}
    </main>
  );
}

function CartaoPedido({
  pedido: p,
  temAcesso,
  podePropor,
  linkVerificar,
}: {
  pedido: PedidoRadar;
  temAcesso: boolean;
  podePropor: boolean;
  linkVerificar: string | null;
}) {
  const modoPrazo = p.modoContato === "propostas_prazo";
  const propus = p.jaPropus;
  const esgotado = p.totalPropostas >= p.maxPropostas && !propus;
  const liberado = podePropor || propus; // quem já propôs pode voltar a ver e editar sem gastar proposta
  const linkPedido = linkPedidoRadarLoja(p.id);
  // Só manda oferta quem atende ESTE pedido (plano com Radar e dentro da área).
  const naArea = p.podeProporAqui ?? temAcesso;
  // Pedido "Todo mundo" para quem não pode propor (sem plano ou loja de fora da área): mostra os
  // detalhes e convida a indicar (nunca o desbloqueio de plano).
  const soIndicar = p.visibilidade === "todos" && !naArea && !p.souComprador && !propus;
  const foraDaArea = soIndicar && temAcesso;

  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere] md:p-4 @max-3xs:px-1.5">
      <h2 className="text-base font-semibold text-beringela">
        <Link href={p.souComprador ? linkMeuPedidoRadar(p.id) : linkPedido} prefetch={false} className="flex min-h-toque items-center justify-between gap-2 rounded-campo hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro @max-3xs:flex-wrap @max-3xs:gap-1">
          <span className="@max-3xs:contents">
            <span className="@max-3xs:w-full">{formatarNome(p.titulo)}</span>
            <span className="block text-lg font-bold tabular-nums @max-3xs:flex-1">{faixaPreco(p.precoMinCentavos, p.precoMaxCentavos)}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
        </Link>
      </h2>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-legenda text-texto-suave">
        <span className="inline-flex items-center gap-1">
          <MapPin className="size-4 shrink-0" aria-hidden />
          {p.areaTexto ?? p.cidade}
        </span>
        <span className="inline-flex items-center gap-1">
          <Clock className="size-4 shrink-0" aria-hidden />
          {tempoAtras(p.criadoEm)}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1 empty:hidden">
        {p.categoriaNome && <Badge variant="secondary">{p.categoriaNome}</Badge>}
        {p.urgencia !== "normal" && (
          <Badge variant="warning">
            <Flame aria-hidden />
            {p.urgencia === "hoje" ? "Precisa hoje" : "Esta semana"}
          </Badge>
        )}
        {modoPrazo && p.propostasAte && (
          <Badge variant="warning">
            <Hourglass aria-hidden />
            Propostas até {dataHoraCurta(p.propostasAte)}
          </Badge>
        )}
        <SeloVisibilidade visibilidade={p.visibilidade} />
        {p.compradorCertificado && (
          <Badge variant="success">
            <BadgeCheck aria-hidden />
            Comprador certificado
          </Badge>
        )}
      </div>
      {temAcesso || soIndicar ? (
        <>
          {p.detalhes && <p className="line-clamp-2 text-base whitespace-pre-line text-texto">{p.detalhes}</p>}
          {temAcesso && !foraDaArea && p.compradorNome && (
            <p className="text-sm text-texto-suave">
              Comprador: {p.compradorNome}
              {modoPrazo ? " · escolhe entre as ofertas" : " · contato por WhatsApp"}
            </p>
          )}
        </>
      ) : !p.souComprador && (
        <p className="inline-flex items-center gap-1 text-sm text-texto-suave">
          <Lock className="size-4 shrink-0" aria-hidden />
          Detalhes para lojas com acesso ao Radar
        </p>
      )}

      {foraDaArea && (
        <p className="inline-flex items-start gap-2 text-sm font-semibold text-beringela">
          <MapPinOff className="mt-1 size-5 shrink-0" aria-hidden />
          Este pedido é para lojas de {p.areaTexto ?? p.cidade}.
        </p>
      )}

      <p className="inline-flex items-center gap-1 text-sm text-texto-suave">
        <Users className="size-4 shrink-0" aria-hidden />
        {p.totalPropostas === 0 ? "Nenhuma proposta ainda" : `${p.totalPropostas} de ${p.maxPropostas} propostas enviadas`}
      </p>
      <div className="flex flex-col">
        {p.souComprador ? (
          <Botao href={linkMeuPedidoRadar(p.id)} variante="secundario" icone={<Users />} tamanho="toque">
            Seu pedido · ver propostas
          </Botao>
        ) : soIndicar ? (
          <Botao href={linkPedido} variante="secundario" icone={<Lightbulb />} tamanho="toque">
            Eu sei onde tem
          </Botao>
        ) : !temAcesso && linkVerificar ? (
          <Botao href={linkVerificar} variante="secundario" icone={<ShieldCheck />} tamanho="toque">
            Verificar minha loja
          </Botao>
        ) : !temAcesso || !liberado ? (
          <Botao href={`${LINK_PLANOS}?origem=radar`} variante="secundario" icone={<Lock />} tamanho="toque">
            Conhecer os planos
          </Botao>
        ) : esgotado ? (
          <Botao variante="secundario" icone={<Send />} tamanho="toque" disabled>
            Propostas esgotadas
          </Botao>
        ) : (
          <Botao
            href={`${linkPedido}?propor=1`}
            variante="secundario"
            icone={<Send />}
            tamanho="toque"
          >
            {propus ? "Ver minha proposta" : "Mandar oferta"}
          </Botao>
        )}
      </div>
    </article>
  );
}

function FaixaUpgrade({ planos, titulo }: { planos: PlanoResumo[]; titulo: string }) {
  // Nomes e preços vêm do painel administrativo (tabela planos)
  const lista = planos.map((p) => `${p.nome} (${reaisCentavos.format(p.preco_centavos / 100)}${!p.periodo_dias ? "" : ` por ${p.periodo_dias} ${p.periodo_dias === 1 ? "dia" : "dias"}`})`).join(" ou ");
  return (
    <section className="flex flex-col gap-2 rounded-card bg-selecao p-3 [overflow-wrap:anywhere] text-beringela md:p-4">
      <p className="text-lg font-semibold">{titulo}</p>
      <p className="text-base text-texto">
        Confira {lista || "os planos com Radar"}. Para enviar propostas, verifique também sua loja ou seu perfil de vendedor.
      </p>
      <Botao href={`${LINK_PLANOS}?origem=radar`} larguraTotal tamanho="acao">
        Ver planos
      </Botao>
    </section>
  );
}
