"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, CheckCircle2, Radar, Star } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";
import { Aviso } from "@/components/conta/aviso";
import { CaixaResultado, FluxoCobranca } from "@/components/cobranca/fluxo-cobranca";
import { dataPorExtenso } from "@/components/conta/resumo-plano";
import { preco } from "@/lib/formato";
import { linkMeuPlano } from "@/lib/rotas";
import { pedirPlano } from "@/app/(conta)/pagar/actions";
import type { MeuPagamento, MinhaAssinatura, OpcaoAssinatura } from "@/lib/tipos-cobranca";
import { Badge } from "@/components/ui/badge";

// "Meu plano" · escolher plano e período → ver como o pagamento entra (antes de pagar) → Pix/cartão.
// Planos, preços, períodos e descontos vêm do banco (opcoes_assinatura). Nada fixo aqui.

export type EscolherPlanoProps = {
  opcoes: OpcaoAssinatura[];
  assinatura: MinhaAssinatura;
  pagamentoLigado: boolean;
  precisaDocumento: boolean;
  planoInicial?: string | null;
  pagamentoInicial?: MeuPagamento | null;
};

// "meses" no banco = quantos períodos do plano (periodo_dias × meses). O nome sai dos dias de verdade.
const nomePeriodo = (meses: number, dias: number | null) =>
  dias ? `${dias} dias` : meses === 1 ? "Um período" : `${meses} períodos`;

/** Como o pagamento vai entrar no plano, em palavras simples. */
export function textoRegra(o: Pick<OpcaoAssinatura, "regra" | "nome" | "inicio" | "fim">, planoAtual: string | null): string {
  const fim = dataPorExtenso(o.fim);
  switch (o.regra) {
    case "inicio":
      return `Após a confirmação, você começa a usar ${o.nome} com validade até ${fim}.`;
    case "renovacao":
      return `Soma ao seu plano: o ${o.nome} passa a valer até ${fim}.`;
    case "troca_agora":
      return `Troca agora: o ${o.nome} começa hoje e vale até ${fim}. O valor é do período inteiro e os dias que faltavam do ${planoAtual ?? "plano atual"} não passam para o novo.`;
    case "proximo_periodo":
      return `Seu ${planoAtual ?? "plano atual"} continua até ${dataPorExtenso(o.inicio)}. O ${o.nome} começa depois e vale até ${fim}.`;
    case "renovacao_proximo":
      return `Soma ao ${o.nome} que já está marcado: ele passa a valer até ${fim}.`;
    default:
      return "";
  }
}

export function EscolherPlano({ opcoes, assinatura, pagamentoLigado, precisaDocumento, planoInicial, pagamentoInicial }: EscolherPlanoProps) {
  const router = useRouter();
  const periodos = useMemo(() => [...new Set(opcoes.map((o) => o.meses))].sort((a, b) => a - b), [opcoes]);
  // A cobrança salva tem preço e status próprios, mesmo quando o catálogo mudou.
  const retomado = pagamentoInicial?.tipo === "assinatura" ? pagamentoInicial : null;
  const inicial = retomado;
  const [ocupado, setOcupado] = useState(false);
  const atualizarPlano = useCallback(() => router.refresh(), [router]);
  const [meses, setMeses] = useState<number>(() => (inicial ? inicial.meses : periodos[0] ?? 1));
  const planos = opcoes.filter((o) => o.meses === meses);
  const [codigo, setCodigo] = useState<string | null>(() => {
    if (inicial) return inicial.plano_codigo;
    const daLista = planos.find((o) => o.codigo === planoInicial && o.disponivel);
    return daLista?.codigo ?? planos.find((o) => o.disponivel && o.atual)?.codigo ?? planos.find((o) => o.disponivel)?.codigo ?? null;
  });
  // Com uma cobrança esperando pagamento, plano e período ficam presos (o Pix é daquele valor).
  const [travado, setTravado] = useState(inicial?.status === "pendente");
  const opcao = planos.find((o) => o.codigo === codigo) ?? null;
  const planoAtual = assinatura.plano_nome && !assinatura.e_teste && assinatura.preco_centavos > 0 ? assinatura.plano_nome : null;

  function resultado(p: MeuPagamento) {
    return <CaixaResultado icone="ok" titulo="Pagamento confirmado">
      <p className="max-w-sm text-sm text-texto-suave">{p.concedido_de && p.regra === "proximo_periodo"
        ? `${p.plano_nome ?? "Seu plano"} começa em ${dataPorExtenso(p.concedido_de)} e vale até ${dataPorExtenso(p.concedido_ate)}.`
        : p.concedido_ate ? `${p.plano_nome ?? "Seu plano"} vale até ${dataPorExtenso(p.concedido_ate)}.` : "Seu pagamento foi recebido. Consulte a situação do plano acima."}</p>
      <Botao href="/minha-conta" variante="secundario" tamanho="toque" larguraTotal className="max-w-sm">Ir para Minha conta</Botao>
    </CaixaResultado>;
  }
  if (retomado) return <div className="flex flex-col gap-4">
    <p className="text-base font-semibold">{retomado.plano_nome ?? retomado.plano_codigo ?? "Plano"} · <span className="whitespace-nowrap">{preco(retomado.valor_centavos)}</span> · {nomePeriodo(retomado.meses, opcao?.dias ?? null)}</p>
    <FluxoCobranca key={retomado.id} valorCentavos={retomado.valor_centavos} precisaDocumento={precisaDocumento}
      pagamentoInicial={retomado} pedir={() => Promise.resolve({ok:false,erro:{mensagem:"Escolha um plano para iniciar um novo pedido."}})}
      aoMudarPagamento={(id) => router.replace(linkMeuPlano({ pagamentoId: id }), { scroll: false })}
      aoPagar={atualizarPlano} sucesso={resultado} desligado={!pagamentoLigado} />

  </div>;

  if (opcoes.length === 0) {
    return (
      <Aviso tipo="info">
        <span>Nenhum plano à venda para você agora. Fale com a equipe Mercado da Região se precisar.</span>
      </Aviso>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {periodos.length > 1 && (
        <div className="flex flex-col gap-2">
          <p className="text-base font-semibold">Período do plano</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Período">
            {periodos.map((m) => {
              const exemplo = opcoes.find((o) => o.meses === m);
              const desconto = exemplo?.desconto_percentual ?? 0;
              return (
                <Chip key={m} tamanho="toque" ativo={m === meses} disabled={ocupado || (travado && m !== meses)} onClick={() => { setMeses(m); if (!opcoes.some((o) => o.meses === m && o.codigo === codigo && o.disponivel)) setCodigo(opcoes.find((o) => o.meses === m && o.disponivel)?.codigo ?? null); }}>
                  {nomePeriodo(m, exemplo?.dias ?? null)}
                  {desconto > 0 ? ` · ${desconto.toLocaleString("pt-BR")}% de desconto` : ""}
                </Chip>
              );
            })}
          </div>
        </div>
      )}

      <fieldset className="flex min-w-0 flex-col gap-2">
        <legend className="mb-2 text-base font-semibold">Escolha o plano</legend>
        {planos.map((o) => (
          <CartaoPlano
            key={o.codigo}
            opcao={o}
            ativo={o.codigo === codigo}
            travado={ocupado || (travado && o.codigo !== codigo)}
            onEscolher={() => setCodigo(o.codigo)}
          />
        ))}
        {travado && (
          <p className="text-sm text-texto-suave">Para trocar de plano, toque em &quot;Escolher outra opção&quot; na cobrança.</p>
        )}
      </fieldset>

      {!pagamentoLigado ? (
        <Aviso tipo="info">
          <span>O pagamento online ainda não está disponível. Se precisar assinar agora, fale com a equipe do Mercado da Região.</span>
        </Aviso>
      ) : opcao && opcao.disponivel ? (
        <FluxoCobranca
          key={`${opcao.codigo}:${opcao.meses}`}
          valorCentavos={opcao.valor_centavos}
          precisaDocumento={precisaDocumento}
          pagamentoInicial={inicial && inicial.plano_codigo === opcao.codigo && inicial.meses === opcao.meses ? inicial : null}
          pedir={(forma, doc) => pedirPlano(opcao.codigo, opcao.meses, forma, doc, opcao.valor_centavos)}
          aoMudarPagamento={(id) => {
            setTravado(id !== null);
            router.replace(linkMeuPlano({ pagamentoId: id }), { scroll: false });
          }}
          aoOcupar={setOcupado}
          aoPagar={atualizarPlano}
          nota={textoRegra(opcao, planoAtual) || undefined}
          sucesso={resultado}
        />
      ) : opcao?.motivo ? (
        <Aviso tipo="atencao">
          <span>{opcao.motivo}</span>
        </Aviso>
      ) : null}
    </div>
  );
}

function CartaoPlano({
  opcao: o,
  ativo,
  travado = false,
  onEscolher,
}: {
  opcao: OpcaoAssinatura;
  ativo: boolean;
  /** Há uma cobrança esperando pagamento de outro plano: não dá para trocar agora. */
  travado?: boolean;
  onEscolher: () => void;
}) {
  const bloqueado = !o.disponivel || travado;
  const porPeriodo = `por ${o.dias} dias`;
  return (
    <label
      className={`relative flex min-h-toque cursor-pointer gap-2.5 rounded-card border p-3 sm:p-4 transition-colors focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-laranja-escuro @max-3xs/conta:flex-col @max-3xs/conta:p-2 ${
        ativo ? "border-laranja-escuro bg-selecao" : "border-borda bg-cartao"
      } ${bloqueado ? "cursor-not-allowed opacity-70" : ""}`}
    >
      <input type="radio" name="plano" value={o.codigo} checked={ativo} disabled={bloqueado} onChange={onEscolher} className="sr-only" />
      <span
        className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 ${ativo ? "border-laranja-escuro bg-laranja-escuro text-white" : "border-borda bg-cartao"}`}
        aria-hidden
      >
        {ativo && <CheckCircle2 className="size-4" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-base leading-tight font-semibold [overflow-wrap:anywhere]">
            {o.nome}
            {o.recomendado && (
              <Badge variant="solid" className="@max-3xs/conta:px-1">
                <Star className="size-3.5" aria-hidden />
                Recomendado
              </Badge>
            )}
          </span>
          <span className="text-lg leading-tight font-bold text-beringela tabular-nums">
            <span className="whitespace-nowrap">{preco(o.valor_centavos)}</span> <span className="text-sm font-normal text-texto-suave">{porPeriodo}</span>
          </span>
        </span>
        {o.desconto_percentual > 0 && (
          <span className="text-sm font-semibold text-verde-escuro">
            Economia de <span className="whitespace-nowrap">{preco(o.preco_centavos * o.meses - o.valor_centavos)}</span> no período
          </span>
        )}
        {o.descricao && <span className="text-sm text-texto-suave">{o.descricao}</span>}
        <span className="flex items-start gap-2 text-sm">
          <Check className="mt-0.5 size-4 shrink-0 text-verde-escuro" aria-hidden />
          {o.limite_anuncios === null ? "Anúncios sem limite" : `Até ${o.limite_anuncios} anúncios no ar`}
        </span>
        <span className="flex items-start gap-2 text-sm">
          <Radar className="mt-0.5 size-4 shrink-0 text-laranja-escuro" aria-hidden />
          {o.acesso_radar
            ? o.propostas_radar_mes === null
              ? "Radar de Negócios sem limite de propostas"
              : `Radar com ${o.propostas_radar_mes} propostas por mês`
            : "Sem Radar de Negócios"}
        </span>
        {o.atual && <span className="text-sm font-semibold text-verde-escuro">Seu plano atual</span>}
        {bloqueado && o.motivo && <span className="text-sm font-semibold text-aviso">{o.motivo}</span>}
      </span>
    </label>
  );
}
