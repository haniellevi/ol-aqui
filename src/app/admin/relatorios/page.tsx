import { Check, ChevronDown, Download, SlidersHorizontal } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { inteiro, reais } from "@/lib/admin/formato";
import {
  NOME_RELATORIO,
  NOME_TIPO_RECEITA,
  TIPOS_RECEITA,
  atalhosPeriodo,
  dataBr,
  filtrosNoEndereco,
  lerFiltrosRelatorio,
  lerRelatorios,
  nomeMes,
  receitaPorMes,
  somarPor,
} from "@/lib/admin/relatorios";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { Vazio } from "@/components/ui/vazio";
import { Botao, classesBotao } from "@/components/ui/botao";
import { classesChip } from "@/components/ui/chip";
import { LINK_ADMIN_RELATORIOS } from "@/lib/rotas";
import type { FiltrosRelatorio as Filtros, RelatorioId } from "@/lib/tipos-relatorios";
import { Barras } from "./barras";
import { FiltrosRelatorio } from "./filtros";
import { Alert } from "@/components/ui/alert";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";

export const metadata = { title: "Relatórios" };

type Params = Promise<Record<string, string | string[] | undefined>>;

const pct = (parte: number, todo: number) => (todo > 0 ? `${((parte / todo) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "Sem base");

function Bloco({
  id, filtros, valor, detalhe, falhou, saida, children,
}: {
  id: RelatorioId;
  filtros: Filtros;
  valor: string;
  detalhe: string;
  falhou: boolean;
  saida: { href: string; texto: string };
  children: React.ReactNode;
}) {
  const nome = NOME_RELATORIO[id];
  return (
    <details className="group py-1">
      <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo py-1 text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden">
        <h2 id={`rel-${id}`} className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="text-base @lg/painel:text-lg">{id === "anuncios" ? "Anúncios" : nome}</span>
            {falhou ? (
              <span className="text-sm text-perigo">Falha na consulta</span>
            ) : children ? (
              <span className="text-lg font-bold tabular-nums">{valor}</span>
            ) : (
              <span className="text-sm text-texto-suave">Sem dados</span>
            )}
          </span>
          {!falhou && children && <span className="block text-sm font-normal text-texto-suave tabular-nums">{detalhe}</span>}
        </h2>
        <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
      </summary>
      <div className="space-y-2 pt-1 pb-2">
        <a
          href={`${LINK_ADMIN_RELATORIOS}/csv?${filtrosNoEndereco(filtros, { r: id })}`}
          download
          aria-label={`Baixar CSV de ${nome}`}
          className={classesBotao("texto", false, "max-w-full gap-1 px-1 text-sm", "toque")}
        >
          <Download className="size-4" aria-hidden />
          Baixar CSV
        </a>
        {falhou ? (
          <>
            <Aviso tipo="erro">Não foi possível consultar este relatório.</Aviso>
            <a href={`${LINK_ADMIN_RELATORIOS}?${filtrosNoEndereco(filtros)}`} className={classesBotao("secundario", false, "max-w-full px-1", "toque")}>
              Tentar de novo
            </a>
          </>
        ) : children || (
          <Vazio titulo="Sem dados neste período" className="gap-1 p-1">
            <Botao variante="texto" tamanho="toque" href={saida.href} className="max-w-full px-1">{saida.texto}</Botao>
          </Vazio>
        )}
      </div>
    </details>
  );
}

export default async function RelatoriosPage({ searchParams }: { searchParams: Params }) {
  const { supabase } = await exigirAdmin();
  const { filtros, aviso } = lerFiltrosRelatorio(await searchParams);
  const [rel, regioesR] = await Promise.all([lerRelatorios(supabase, filtros), supabase.from("microrregioes").select("id, nome").order("nome")]);
  const regioes = (regioesR.data ?? []) as { id: string; nome: string }[];
  const atalhos = atalhosPeriodo();
  const linkAtalho = (de: string, ate: string) => `${LINK_ADMIN_RELATORIOS}?${filtrosNoEndereco({ ...filtros, de, ate })}`;
  const doze = atalhos.find((a) => a.id === "12m")!;
  const jaDoze = filtros.de <= doze.de && filtros.ate >= doze.ate;
  const saida = !jaDoze
    ? { href: linkAtalho(doze.de, doze.ate), texto: "Ver os últimos 12 meses" }
    : filtros.regiao
      ? { href: `${LINK_ADMIN_RELATORIOS}?${filtrosNoEndereco({ ...filtros, regiao: null })}`, texto: "Ver todas as regiões" }
      : { href: "/admin", texto: "Voltar ao resumo do painel" };
  const nomeRegiao = filtros.regiao ? regioes.find((r) => r.id === filtros.regiao)?.nome ?? "Região escolhida" : "Todas as regiões";

  const f = rel.funil;
  const porCategoria = rel.anuncios ? somarPor(rel.anuncios, (l) => l.categoria, (l) => [l.no_ar, l.publicados]) : [];
  const porCidade = rel.anuncios ? somarPor(rel.anuncios, (l) => l.cidade, (l) => [l.no_ar, l.publicados]) : [];
  const conv = rel.conversao ?? [];
  const convTotal = conv.reduce(
    (t, l) => ({ comecaram: t.comecaram + l.comecaram, pagaram: t.pagaram + l.pagaram, em_teste: t.em_teste + l.em_teste, nao: t.nao + l.nao_pagaram }),
    { comecaram: 0, pagaram: 0, em_teste: 0, nao: 0 },
  );
  const receita = rel.receita ? receitaPorMes(rel.receita) : [];
  const receitaTotal = receita.reduce((t, m) => t + m.total, 0);
  const receitaTipo = TIPOS_RECEITA.map((t) => ({ tipo: t, total: receita.reduce((s, m) => s + m.tipos[t], 0) }));
  const aki = rel.aki ?? [];
  const akiTotal = aki.reduce((t, m) => t + m.custo_centavos, 0);

  const noAr = porCategoria.reduce((soma, c) => soma + c.valores[0], 0);
  const publicados = porCategoria.reduce((soma, c) => soma + c.valores[1], 0);
  const pagamentos = rel.receita?.reduce((soma, l) => soma + l.quantidade, 0);
  const respostas = aki.reduce((soma, l) => soma + l.respostas, 0);
  const erros = aki.reduce((soma, l) => soma + l.erros, 0);
  const conversas = aki.reduce((soma, l) => soma + l.conversas, 0);
  const colunas = ["Iniciaram", "Pagaram", "Em teste", "Sem pagar", "Conversão"];
  const comum = { filtros, saida };

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <Titulo>Relatórios</Titulo>
      <Cartao className="py-1 @max-3xs/area:px-1">
        <details className="group">
          <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo py-1 text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal className="size-4 shrink-0 @max-3xs/painel:hidden" aria-hidden />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-semibold">Período e região</span>
              <span className="text-texto-suave">
                <time dateTime={filtros.de} className="whitespace-nowrap">{dataBr(filtros.de)}</time> a{" "}
                <time dateTime={filtros.ate} className="whitespace-nowrap">{dataBr(filtros.ate)}</time> · {nomeRegiao}
              </span>
            </span>
            <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-2 py-2">
            <div className="grid grid-cols-1 gap-2 @3xs/painel:grid-cols-2 @2xl/painel:flex @2xl/painel:flex-wrap">
              {/* O GET direto também repõe datas editadas ao tocar no período já selecionado. */}
              {atalhos.map((a) => {
                const ativo = a.de === filtros.de && a.ate === filtros.ate;
                return (
                  <a key={a.id} href={linkAtalho(a.de, a.ate)} className={classesChip(ativo, "justify-center", "toque")} aria-current={ativo ? "true" : undefined}>
                    {ativo && <Check className="size-4 shrink-0" aria-hidden />}
                    <span className="min-w-0 [overflow-wrap:anywhere]">{a.nome}</span>
                  </a>
                );
              })}
            </div>
            <p className="text-legenda text-texto-suave">Até 12 meses, no horário de Fortaleza.</p>
            <FiltrosRelatorio key={filtrosNoEndereco(filtros)} de={filtros.de} ate={filtros.ate} regiao={filtros.regiao} regioes={regioes} />
          </div>
        </details>
        {aviso && <Alert variant="warning" role="status">{aviso}</Alert>}
        {regioesR.error && <Aviso tipo="erro">Não foi possível listar as regiões. Recarregue a página.</Aviso>}
      </Cartao>

      <Cartao className="divide-y divide-borda py-1" aria-label="Totais e detalhes por relatório">
        <Bloco
          {...comum}
          id="funil"
          falhou={!f}
          valor={`${inteiro(f?.visualizacoes)} ${f?.visualizacoes === 1 ? "visualização" : "visualizações"}`}
          detalhe={f && !f.visualizacoes && !f.cliques_whatsapp && !f.vendidos
            ? `Compartilhamentos: ${inteiro(f.compartilhamentos)}`
            : `Cliques no WhatsApp: ${inteiro(f?.cliques_whatsapp)} · Vendidos: ${inteiro(f?.vendidos)}`}
        >
          {f && f.visualizacoes + f.cliques_whatsapp + f.compartilhamentos + f.vendidos > 0 && (
            <>
              <p className="text-sm text-texto-suave">O funil começa nas visualizações dos anúncios. Buscas ficam de fora.</p>
              <Barras
                rotulo="Funil do período"
                itens={[
                  { rotulo: "Visualizações de anúncio", valor: f.visualizacoes, texto: inteiro(f.visualizacoes) },
                  {
                    rotulo: "Cliques no WhatsApp",
                    valor: f.cliques_whatsapp,
                    texto: inteiro(f.cliques_whatsapp),
                    detalhe: f.visualizacoes ? `Cliques por visualização: ${pct(f.cliques_whatsapp, f.visualizacoes)}` : undefined,
                  },
                  { rotulo: "Compartilhamentos", valor: f.compartilhamentos, texto: inteiro(f.compartilhamentos) },
                  {
                    rotulo: "Marcados como vendidos",
                    valor: f.vendidos,
                    texto: inteiro(f.vendidos),
                    detalhe: `Vendas fora do site: ${inteiro(f.vendidos_fora)} · Sem resposta: ${inteiro(f.vendidos_sem_resposta)}`,
                  },
                  {
                    rotulo: "Vendidos pelo Mercado da Região",
                    valor: f.vendidos_pelo_olaki,
                    texto: inteiro(f.vendidos_pelo_olaki),
                    detalhe: f.vendidos ? `${pct(f.vendidos_pelo_olaki, f.vendidos)} dos vendidos` : undefined,
                  },
                ]}
              />
            </>
          )}
        </Bloco>

        <Bloco {...comum} id="anuncios" falhou={!rel.anuncios} valor={`${inteiro(noAr)} no ar`} detalhe={`Publicados no período: ${inteiro(publicados)}`}>
          {porCategoria.length > 0 && (
            <div className="grid gap-3 @2xl/painel:grid-cols-2">
              {[porCategoria, porCidade].map((linhas, i) => (
                <div key={i}>
                  <h3 className="mb-2 text-base text-beringela">{i ? "Por cidade" : "Por categoria"}</h3>
                  <Barras
                    rotulo={i ? "Anúncios no ar por cidade" : "Anúncios no ar por categoria"}
                    cor={i ? "beringela" : "laranja"}
                    itens={linhas.map((c) => ({
                      rotulo: c.nome,
                      valor: c.valores[0],
                      texto: `${inteiro(c.valores[0])} no ar`,
                      detalhe: `Publicados no período: ${inteiro(c.valores[1])}`,
                    }))}
                  />
                </div>
              ))}
            </div>
          )}
        </Bloco>

        <Bloco
          {...comum}
          id="conversao"
          falhou={!rel.conversao}
          valor={pct(convTotal.pagaram, convTotal.comecaram)}
          detalhe={`Lojas que pagaram: ${inteiro(convTotal.pagaram)} de ${inteiro(convTotal.comecaram)}`}
        >
          {conv.length > 0 && (
            <>
              <p className="text-sm">Ainda em teste: {inteiro(convTotal.em_teste)} · Terminaram sem pagar: {inteiro(convTotal.nao)}</p>
              <Table className="block text-sm @xl/painel:table @xl/painel:table-fixed">
                <TableCaption className="sr-only">Conversão por mês de início do teste grátis</TableCaption>
                <TableHeader className="sr-only @xl/painel:not-sr-only">
                  <TableRow>
                    {["Início", ...colunas].map((coluna) => (
                      <TableHead key={coluna} scope="col" className="px-1 text-right whitespace-normal first:text-left">{coluna}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody className="block @xl/painel:table-row-group">
                  {conv.map((l) => (
                    <TableRow key={l.mes} className="grid grid-cols-1 gap-1 py-2 @3xs/painel:grid-cols-3 @xl/painel:table-row">
                      <TableRowHead className="px-0 py-1 font-semibold @xl/painel:px-1">{nomeMes(l.mes)}</TableRowHead>
                      {[inteiro(l.comecaram), inteiro(l.pagaram), inteiro(l.em_teste), inteiro(l.nao_pagaram), pct(l.pagaram, l.comecaram)].map((valor, i) => (
                        <TableCell key={colunas[i]} className="px-0 py-1 @xl/painel:px-1 @xl/painel:text-right">
                          <span className="block text-legenda text-texto-suave @xl/painel:hidden" aria-hidden>{colunas[i]}</span>
                          {valor}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </>
          )}
        </Bloco>

        <Bloco {...comum} id="receita" falhou={!rel.receita} valor={reais(receitaTotal)} detalhe={`Pagamentos confirmados: ${inteiro(pagamentos)}`}>
          {receita.length > 0 && (
            <>
              <p className="text-sm text-texto-suave">Somente pagamentos de produção, pela data de pagamento. Exclui estornos, testes e valores sem origem identificada.</p>
              <dl className="grid gap-2 @2xs/painel:grid-cols-3">
                {receitaTipo.map((r) => (
                  <div key={r.tipo}>
                    <dt className="text-sm text-texto-suave">{NOME_TIPO_RECEITA[r.tipo]}</dt>
                    <dd className="font-semibold text-beringela tabular-nums">{reais(r.total)} <span className="text-legenda font-normal">({pct(r.total, receitaTotal)})</span></dd>
                  </div>
                ))}
              </dl>
              <h3 className="text-base text-beringela">Recebimentos por mês</h3>
              <Barras
                rotulo="Recebimentos por mês"
                cor="verde"
                itens={receita.map((m) => ({
                  rotulo: nomeMes(m.mes),
                  valor: m.total,
                  texto: reais(m.total),
                  detalhe: TIPOS_RECEITA.map((t) => `${NOME_TIPO_RECEITA[t]}: ${reais(m.tipos[t])}`).join(" · "),
                }))}
              />
            </>
          )}
        </Bloco>

        <Bloco {...comum} id="aki" falhou={!rel.aki} valor={reais(akiTotal)} detalhe={`Respostas: ${inteiro(respostas)} · Com erro: ${inteiro(erros)}`}>
          {aki.length > 0 && (
            <>
              <p className="text-sm text-texto-suave">Conversas somadas por mês: {inteiro(conversas)}. O custo inclui os testes do painel.</p>
              <Barras
                rotulo="Custo da Lia por mês"
                cor="beringela"
                itens={aki.map((m) => ({
                  rotulo: nomeMes(m.mes),
                  valor: m.custo_centavos,
                  texto: reais(m.custo_centavos),
                  detalhe: `Respostas: ${inteiro(m.respostas)} · Conversas: ${inteiro(m.conversas)} · Erros: ${inteiro(m.erros)}${akiTotal ? ` · ${pct(m.custo_centavos, akiTotal)} do período` : ""}`,
                }))}
              />
            </>
          )}
        </Bloco>
      </Cartao>
      <p className="text-legenda text-texto-suave">Abra um relatório para ver detalhes e baixar o CSV. Os dados não identificam pessoas.</p>
    </div>
  );
}
