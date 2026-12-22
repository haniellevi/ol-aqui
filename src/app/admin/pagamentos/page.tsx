import { NativeSelect } from "@/components/ui/native-select";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { ChevronDown, CircleAlert, Download, ExternalLink, MessageCircle, Receipt, SlidersHorizontal } from "lucide-react";
import { exigirTela } from "@/lib/admin/equipe";
import { LINK_ADMIN_PAGAMENTOS } from "@/lib/rotas";
import { inteiro, quando, reais } from "@/lib/admin/formato";
import {
  LIMITE_DEVOLUCOES,
  NOME_AMBIENTE,
  NOME_STATUS,
  NOME_TIPO,
  STATUS_PAGAMENTOS,
  TIPOS_PAGAMENTOS,
  devolucoesAFazer,
  filtrosNoEndereco,
  lerFiltros,
  linkSeguro,
  listarPagamentos,
} from "@/lib/admin/pagamentos";
import { Aviso, Cartao, Titulo, estiloCampo } from "@/components/admin/ui";
import { CopiarLink } from "./copiar-link";
import type { PagamentoAdmin, ResumoPagamentos, StatusPagamento } from "@/lib/tipos-cobranca";
import { Badge, type TomSelo } from "@/components/ui/badge";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";

export const metadata = { title: "Pagamentos" };

// Tela 6 · Pagamentos: filtros (status, tipo, região, período), totais, link da fatura do Asaas,
// reenviar o link (pelo WhatsApp da loja ou copiar), devoluções a fazer e exportar CSV. Tudo com o token do admin (RLS).

const LIMITE = 200;
const ambientes = { ...NOME_AMBIENTE, sandbox: "Testes" };
const dataCurta = (data: string) => data.split("-").reverse().join("/");
const dia = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Fortaleza" });
const acao = classesBotao("texto", false, "max-w-full px-2 text-sm", "toque");
const abrir = "flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm text-beringela [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />;

const COR_STATUS: Record<StatusPagamento, TomSelo> = {
  pendente: "warning",
  pago: "success",
  vencido: "destructive",
  estornado: "secondary",
  cancelado: "secondary",
};

type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function PagamentosPage({ searchParams }: { searchParams: Params }) {
  const { supabase, papel } = await exigirTela("pagamentos"); // administrador e financeiro
  const filtros = lerFiltros(await searchParams);

  const [lista, resumoR, devolver, regioesR, planosR] = await Promise.all([
    listarPagamentos(supabase, filtros, LIMITE).catch(() => null),
    supabase.rpc("admin_resumo_pagamentos_filtrado", {
      p_status: filtros.status,
      p_tipo: filtros.tipo,
      p_regiao: filtros.regiao,
      p_de: filtros.de,
      p_ate: filtros.ate,
      p_ambiente: filtros.ambiente === "todos" ? null : filtros.ambiente,
      p_loja: filtros.loja,
    }),
    devolucoesAFazer(supabase, filtros).catch(() => null),
    supabase.from("microrregioes").select("id, nome").order("nome"),
    supabase.from("planos").select("codigo, nome"),
  ]);

  const resumo = ((resumoR.data ?? []) as ResumoPagamentos[]).map((r) => ({
    ...r,
    quantidade: Number(r.quantidade),
    total_centavos: Number(r.total_centavos),
  }));
  const somar = (s: StatusPagamento) => resumo.filter((r) => r.status === s).reduce((t, r) => t + r.total_centavos, 0);
  const contar = (s: StatusPagamento) => resumo.filter((r) => r.status === s).reduce((t, r) => t + r.quantidade, 0);
  const regioes = (regioesR.data ?? []) as { id: string; nome: string }[];
  const nomeRegiao = new Map(regioes.map((r) => [r.id, r.nome]));
  const nomePlano = new Map(((planosR.data ?? []) as { codigo: string; nome: string }[]).map((p) => [p.codigo, p.nome]));
  const endereco = filtrosNoEndereco(filtros);
  const filtrando = endereco.length > 0;
  const recarregar = `${LINK_ADMIN_PAGAMENTOS}${endereco ? `?${endereco}` : ""}`;
  const contexto = { nomePlano, nomeRegiao, misto: filtros.ambiente === "todos" };

  const loja = filtros.loja && (lista?.[0]?.vitrine_nome || devolver?.[0]?.vitrine_nome || "Loja selecionada");
  const criterios = [
    filtros.status && NOME_STATUS[filtros.status],
    filtros.tipo && NOME_TIPO[filtros.tipo],
    filtros.regiao && (nomeRegiao.get(filtros.regiao) ?? "Região selecionada"),
    filtros.de && `De ${dataCurta(filtros.de)}`,
    filtros.ate && `Até ${dataCurta(filtros.ate)}`,
  ].filter(Boolean).join(" · ");
  const totais = [
    { nome: "Pagos", valor: somar("pago"), quantidade: contar("pago") },
    { nome: "Aguardando", valor: somar("pendente"), quantidade: contar("pendente") },
    { nome: "Devolvidos", valor: somar("estornado"), quantidade: contar("estornado") },
    { nome: "Vencidos e cancelados", valor: somar("vencido") + somar("cancelado"), quantidade: contar("vencido") + contar("cancelado") },
  ];
  const falhas = [
    (resumoR.error || !resumoR.data) && "totais",
    lista === null && "cobranças",
    devolver === null && "devoluções",
    regioesR.error && "regiões",
    planosR.error && "nomes dos planos",
  ].filter(Boolean);

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <Titulo>Pagamentos</Titulo>
        <a href={`${LINK_ADMIN_PAGAMENTOS}/csv${endereco ? `?${endereco}` : ""}`} className={acao} download>
          <Download aria-hidden />Exportar CSV
        </a>
      </div>

      <Cartao className="py-1 @max-3xs/area:px-1">
        <details key={endereco} className="group">
          <summary className={`${abrir} font-semibold @max-3xs/painel:flex-wrap @max-3xs/painel:gap-0`}>
            <span className="min-w-0 py-1">
              <span className={filtros.ambiente === "producao" ? undefined : "text-aviso"}>{ambientes[filtros.ambiente]}</span>
              <span className="block text-legenda font-normal text-texto-suave">{criterios || "Todos os períodos"}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2"><SlidersHorizontal aria-hidden className="size-4 @max-3xs/painel:hidden" />Filtros{seta}</span>
          </summary>
          <form method="get" action={LINK_ADMIN_PAGAMENTOS} className="grid grid-cols-1 items-end gap-2 py-2 @3xs/painel:grid-cols-2 @2xl/painel:grid-cols-4">
            {filtros.loja && <input type="hidden" name="loja" value={filtros.loja} />}
            <label className="min-w-0 text-sm font-semibold text-beringela @3xs/painel:col-span-2">
              Ambiente
              <NativeSelect name="ambiente" defaultValue={filtros.ambiente} className="mt-1">
                {Object.entries(ambientes).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
              </NativeSelect>
            </label>
            <label className="min-w-0 text-sm font-semibold text-beringela">
              Situação
              <NativeSelect name="status" defaultValue={filtros.status ?? ""} className="mt-1">
                <option value="">Todas</option>
                {STATUS_PAGAMENTOS.map((s) => (
                  <option key={s} value={s}>
                    {NOME_STATUS[s]}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="min-w-0 text-sm font-semibold text-beringela">
              Tipo
              <NativeSelect name="tipo" defaultValue={filtros.tipo ?? ""} className="mt-1">
                <option value="">Todos</option>
                {TIPOS_PAGAMENTOS.map((t) => (
                  <option key={t} value={t}>
                    {NOME_TIPO[t]}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="col-span-full min-w-0 text-sm font-semibold text-beringela @2xl/painel:col-span-2">
              Região
              <NativeSelect name="regiao" defaultValue={filtros.regiao ?? ""} className="mt-1">
                <option value="">Todas</option>
                {filtros.regiao && !nomeRegiao.has(filtros.regiao) && <option value={filtros.regiao}>Região selecionada</option>}
                {regioes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nome}
                  </option>
                ))}
              </NativeSelect>
            </label>
            <label className="min-w-0 text-sm font-semibold text-beringela @max-2xs/painel:col-span-full">
              De
              <input type="date" name="de" defaultValue={filtros.de ?? ""} className={`${estiloCampo} @max-xs/painel:px-1`} />
            </label>
            <label className="min-w-0 text-sm font-semibold text-beringela @max-2xs/painel:col-span-full">
              Até
              <input type="date" name="ate" defaultValue={filtros.ate ?? ""} className={`${estiloCampo} @max-xs/painel:px-1`} />
            </label>
            <p className="col-span-full text-legenda text-texto-suave">
              Usamos a data do pagamento ou, se ainda não foi pago, a do pedido. Horário de Fortaleza.
            </p>
            <Botao type="submit" tamanho="acao" className="col-span-full justify-self-start">Aplicar filtros</Botao>
          </form>
        </details>
        {filtrando && (loja || lista?.length !== 0) && <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-1">
          {loja && (papel === "administrador"
            ? <a href={`/admin/lojas/${filtros.loja}`} className={acao}>{loja}</a>
            : <span className="text-sm">{loja}</span>)}
          {lista?.length !== 0 && <a href={LINK_ADMIN_PAGAMENTOS} className={acao}>Limpar filtros</a>}
        </div>}
        {!resumoR.error && resumoR.data && <>
          <dl aria-label="Totais dos pagamentos" className="grid gap-x-2 gap-y-1 border-t border-borda py-2 tabular-nums lg:grid-cols-4 @3xs/painel:grid-cols-2">
            {totais.map(({ nome, valor, quantidade }) => (
              <div key={nome} className="flex flex-col justify-between">
                <dt className="text-legenda text-texto-suave">{nome} ·&nbsp;{inteiro(quantidade)}</dt>
                <dd className="text-lg font-bold text-beringela">{reais(valor)}</dd>
              </div>
            ))}
          </dl>
          {resumo.length > 0 && <details className="group border-t border-borda">
            <summary className={`${abrir} font-semibold`}>Totais por tipo{seta}</summary>
            <Table rotulo="Resumo de pagamentos por tipo" className="text-sm @max-2xs/painel:block">
              <TableCaption className="sr-only">Totais de pagamentos por tipo e situação</TableCaption>
              <TableHeader className="@max-2xs/painel:sr-only">
                <TableRow>
                  <TableHead scope="col" className="px-1 [overflow-wrap:normal] whitespace-normal">Tipo e situação</TableHead>
                  <TableHead scope="col" className="px-1 text-right">Qtd.</TableHead>
                  <TableHead scope="col" className="px-1 text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="@max-2xs/painel:block">
                {resumo.map((r) => (
                  <TableRow key={`${r.tipo}:${r.status}`} className="@max-2xs/painel:grid @max-2xs/painel:gap-1 @max-2xs/painel:py-2">
                    <TableRowHead className="px-1 [overflow-wrap:normal] @max-2xs/painel:p-0">
                      {NOME_TIPO[r.tipo] ?? r.tipo}
                      <span className="block text-legenda text-texto-suave">{NOME_STATUS[r.status] ?? r.status}</span>
                    </TableRowHead>
                    {[["Quantidade", inteiro(r.quantidade)], ["Total", reais(r.total_centavos)]].map(([rotulo, valor]) => (
                      <TableCell key={rotulo} className="px-1 text-right whitespace-nowrap @max-2xs/painel:flex @max-2xs/painel:flex-wrap @max-2xs/painel:items-baseline @max-2xs/painel:justify-between @max-2xs/painel:gap-x-1 @max-2xs/painel:p-0">
                        <span aria-hidden className="hidden text-legenda text-texto-suave @max-2xs/painel:inline">{rotulo}</span>
                        {valor}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </details>}
        </>}
      </Cartao>
      {falhas.length > 0 && <Aviso tipo="erro">
        Não foi possível consultar {falhas.join(", ")}.
        <a href={recarregar} className={acao}>Tentar novamente</a>
      </Aviso>}

      {devolver && devolver.length > 0 && (
        <details className="group/fila rounded-card border border-borda bg-cartao">
          <summary id="devolver" className={`${abrir} px-3 py-1`}>
            <CircleAlert aria-hidden className="size-4 shrink-0 text-perigo" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-perigo">Devoluções a fazer ({devolver.length}{devolver.length === LIMITE_DEVOLUCOES && " mais recentes"})</span>
              <span className="block text-legenda text-texto-suave">Só os filtros de ambiente e loja se aplicam.</span>
            </span>
            <ChevronDown aria-hidden className="size-4 shrink-0 group-open/fila:rotate-180" />
          </summary>
          <p className="px-3 pb-2 text-sm text-texto-suave">
            Confira o ambiente antes de devolver no Asaas.
          </p>
          <ul className="divide-y divide-borda border-t border-borda">
            {devolver.map((p) => (
              <LinhaPagamento key={p.id} p={p} {...contexto} />
            ))}
          </ul>
        </details>
      )}

      {lista && <section aria-labelledby="lista">
        <h2 id="lista" className="mb-1 text-lg font-semibold text-beringela">
          Cobranças{lista.length >= LIMITE ? ` · ${LIMITE} mais recentes` : lista.length > 0 && ` (${inteiro(lista.length)})`}
        </h2>
        {lista.length === 0 ? (
          <Vazio icone={<Receipt />} titulo={filtrando ? "Nenhuma cobrança com estes filtros" : "Nenhuma cobrança em produção"}>
            <a href={LINK_ADMIN_PAGAMENTOS} className={acao}>{filtrando ? "Limpar filtros" : "Atualizar"}</a>
          </Vazio>
        ) : (
          <ul className="divide-y divide-borda rounded-card border border-borda bg-cartao">
            {lista.map((p) => (
              <LinhaPagamento key={p.id} p={p} {...contexto} />
            ))}
          </ul>
        )}
        {lista.length >= LIMITE && (
          <p className="mt-3 text-sm text-texto-suave">Para ver mais, use os filtros ou exporte o CSV.</p>
        )}
      </section>}
    </div>
  );
}

/** wa.me com a mensagem e o link da fatura, para a equipe reenviar no WhatsApp do vendedor. */
function reenviarNoWhatsApp(numero: string | null, link: string, oQue: string): string | null {
  const digitos = (numero ?? "").replace(/\D/g, "");
  if (digitos.length < 12) return null;
  const texto = `Olá! Aqui é a equipe Mercado da Região. Segue o link para pagar (${oQue.trim()}): ${link}`;
  return `https://wa.me/${digitos}?text=${encodeURIComponent(texto)}`;
}

function LinhaPagamento({ p, nomePlano, nomeRegiao, misto }: { p: PagamentoAdmin; nomePlano: Map<string, string>; nomeRegiao: Map<string, string>; misto: boolean }) {
  const link = linkSeguro(p.link_pagamento);
  const oQue =
    p.tipo === "assinatura"
      ? `${NOME_TIPO.assinatura} ${p.plano_codigo ? nomePlano.get(p.plano_codigo) ?? p.plano_codigo : ""}${p.meses && p.meses > 1 ? ` · ${p.meses} períodos` : ""}`
      : p.tipo === "anuncio_avulso"
        ? `${NOME_TIPO.anuncio_avulso}${p.anuncio_titulo ? ` · ${p.anuncio_titulo}` : ""}`
        : `${NOME_TIPO.destaque}${p.anuncio_titulo ? ` · ${p.anuncio_titulo}` : ""}`;
  const whatsapp = link && p.status === "pendente" ? reenviarNoWhatsApp(p.vitrine_whatsapp, link, oQue) : null;
  const mostrarVencimento = !p.pago_em && (p.status === "pendente" || p.status === "vencido") && p.vencimento;
  const forma = p.forma && (p.forma === "pix" ? "Pix" : p.forma === "cartao" ? "Cartão" : "Boleto");
  const data = p.pago_em ? `Pago em ${dia.format(new Date(p.pago_em))}`
    : mostrarVencimento ? `Venc. ${dataCurta(mostrarVencimento)}`
    : `Pedido em ${dia.format(new Date(p.criado_em))}`;
  return (
    <li className="py-1">
      <details className="group @container/cobranca px-3">
        <summary className={`${abrir} py-1`}>
          <span className="grid min-w-0 flex-1 items-center gap-x-2 lg:grid-cols-6 @3xs/cobranca:grid-cols-[1fr_auto]">
            <span className="font-semibold lg:col-span-2">{p.vitrine_nome || "Loja"}</span>
            <span className="text-base font-bold tabular-nums md:text-lg lg:col-start-6 lg:row-start-1 @3xs/cobranca:text-right">{reais(p.valor_centavos)}</span>
            <span className="text-legenda text-texto-suave lg:contents">
              <span className="lg:text-sm">{NOME_TIPO[p.tipo]}{forma && <span className="hidden lg:block lg:text-legenda">{forma}</span>}</span>
              <span className="lg:hidden"> · </span>
              <span className="tabular-nums">{data}</span>
            </span>
            <Badge className="lg:justify-self-center @3xs/cobranca:justify-self-end" variant={COR_STATUS[p.status]}>{NOME_STATUS[p.status]}</Badge>
            {(misto || p.ambiente !== "producao") && (
              <span className={`col-span-full text-legenda font-semibold ${p.ambiente === "producao" ? "text-texto-suave" : "text-aviso"}`}>{ambientes[p.ambiente]}</span>
            )}
            {p.devolver_motivo && p.status === "pago" && <span className="col-span-full font-semibold text-perigo">Devolver: {p.devolver_motivo}</span>}
          </span>
          {seta}
        </summary>
        <div className="space-y-2 border-t border-borda py-2 text-sm text-texto-suave">
          <p className="font-semibold text-beringela">{oQue}{forma && ` · ${forma}`}</p>
          <p>{ambientes[p.ambiente]} · {nomeRegiao.get(p.microrregiao_id) ?? "Região não informada"}
            {` · Pedido em ${quando(p.criado_em)}`}
            {p.pago_em && ` · Pago em ${quando(p.pago_em)}`}
            {p.vencimento && !mostrarVencimento && ` · Vencimento ${dataCurta(p.vencimento)}`}
          </p>
          {p.asaas_cobranca_id && <p>Asaas {p.asaas_cobranca_id}</p>}
          {p.observacao && <p>Nota: {p.observacao}</p>}
          <div className="flex flex-wrap gap-2">
            {p.vitrine_nome && <a href={`${LINK_ADMIN_PAGAMENTOS}?loja=${p.vitrine_id}&ambiente=${p.ambiente}`} className={acao}>Ver cobranças da loja</a>}
            {link && <a href={link} target="_blank" rel="noopener noreferrer" className={acao}>
              <ExternalLink aria-hidden />Abrir fatura
            </a>}
          </div>
          {link && p.status === "pendente" && <div className="flex flex-wrap items-center gap-2">
            <CopiarLink link={link} />
            {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={acao}>
              <MessageCircle aria-hidden />Reenviar no WhatsApp
            </a>}
          </div>}
        </div>
      </details>
    </li>
  );
}
