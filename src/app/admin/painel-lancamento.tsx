import { ChevronDown } from "lucide-react";
import { hojeFortaleza, somarDias } from "@/lib/admin/relatorios";
import { Aviso, Cartao, estiloCampo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Table, TableHeader, TableHead, TableBody, TableRow, TableRowHead, TableCell } from "@/components/ui/table";
import { DIAS_RESULTADOS, variacao, type Lancamento, type LinhaPartida, type periodoLancamento } from "@/lib/admin/lancamento";
import { PreparacaoGa4 } from "./preparacao-ga4";
import { AtalhosPeriodo } from "./atalhos-periodo";
import { AvisoSerieMetrica } from "@/components/metricas/aviso-serie";

type Props = { atual: Lancamento | null; anterior: Lancamento | null; periodo: ReturnType<typeof periodoLancamento>; partida?: LinhaPartida | null };
const n = (v: number) => v.toLocaleString("pt-BR");
const data = (s: string) => new Date(s).toLocaleString("pt-BR", {timeZone:"America/Fortaleza"});
const dia = (s: string) => s.split("-").reverse().join("/");
const tituloSecao = "text-lg font-semibold text-beringela";
const resumo = "flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />;

function Indicador({ rotulo, valor, detalhe }: { rotulo: string; valor: string; detalhe?: string }) {
  return <div className="flex flex-wrap items-center justify-between gap-x-2 py-1 [overflow-wrap:anywhere]">
    <dt className="text-sm">{rotulo}</dt>
    <dd className="ml-auto text-right tabular-nums">
      <span className="text-lg font-semibold text-beringela">{valor}</span>
      {detalhe && <span className="block text-legenda text-texto-suave">{detalhe}</span>}
    </dd>
  </div>;
}

function Tabela({titulo, colunas, linhas, children}: {titulo:string;colunas:string[];linhas:(string|number)[][];children:React.ReactNode}) {
  return <Cartao>
    <details className="group">
      <summary className={resumo}><h2 className={tituloSecao}>{titulo}</h2>{seta}</summary>
      {linhas.length ? <Table rotulo={titulo} className="text-sm @max-2xs/painel:block">
        <TableHeader className="@max-2xs/painel:sr-only"><TableRow>{colunas.map((c,i) => <TableHead key={c} scope="col" className={`px-1 text-legenda @3xs/painel:whitespace-normal ${typeof linhas[0][i] === "number" ? "text-right" : ""}`}>{c}</TableHead>)}</TableRow></TableHeader>
        <TableBody className="@max-2xs/painel:block">{linhas.map(([nome,...dados],i) => <TableRow key={i} className="@max-2xs/painel:grid @max-2xs/painel:gap-1 @max-2xs/painel:py-2">
          <TableRowHead className="px-1 @max-2xs/painel:p-0">
            <span aria-hidden className="hidden text-legenda font-normal text-texto-suave @max-2xs/painel:block">{colunas[0]}</span>
            {nome}
          </TableRowHead>
          {dados.map((c,j) => <TableCell key={j} className={`px-1 @max-2xs/painel:flex @max-2xs/painel:flex-wrap @max-2xs/painel:items-baseline @max-2xs/painel:justify-between @max-2xs/painel:gap-x-1 @max-2xs/painel:p-0 ${typeof c === "number" ? "text-right" : ""}`}>
            <span aria-hidden className="hidden text-legenda text-texto-suave @max-2xs/painel:inline">{colunas[j+1]}</span>
            {typeof c === "number" ? n(c) : c}
          </TableCell>)}
        </TableRow>)}</TableBody>
      </Table> : <p className="text-sm">Sem dados para mostrar neste recorte. Confira os critérios abaixo.</p>}
      <p className="mt-2 text-sm text-texto-suave">{children}</p>
    </details>
  </Cartao>;
}
export function PainelLancamento({atual:r,anterior,periodo:p,partida}: Props) {
  const diaLocal = (s: string) => new Intl.DateTimeFormat("en-CA", {timeZone:"America/Fortaleza"}).format(new Date(s));
  const periodoFechado = !!r && p.ate < diaLocal(r.gerado_em);
  const comparacao = (campo: keyof Lancamento["negocio"]) => {
    if (!periodoFechado || !anterior || !r) return;
    const diferenca = variacao(r.negocio[campo],anterior.negocio[campo]);
    return anterior.negocio[campo] ? `${diferenca} ante período anterior` : diferenca;
  };
  // O dia do corte é misto. Só comparar duas janelas integralmente posteriores.
  const diaCorte = r?.corte && r.rollout_fim ? diaLocal(Date.parse(r.corte)>Date.parse(r.rollout_fim) ? r.corte : r.rollout_fim) : null;
  const limiteRetencao = r ? new Date(Date.parse(`${diaLocal(r.gerado_em)}T12:00:00Z`) - 180 * 86400000).toISOString().slice(0,10) : null;
  const comparaTrafego = !!(periodoFechado && anterior && diaCorte && limiteRetencao && p.anteriorDe>=limiteRetencao && p.anteriorDe>diaCorte && anterior.corte===r?.corte && anterior.rollout_fim===r?.rollout_fim);
  const trafego = comparaTrafego && anterior && !r?.medicao.sem_dados && !anterior.medicao.sem_dados ? anterior.medicao : null;
  const hoje = hojeFortaleza();
  return <div className="mt-2 space-y-3 [overflow-wrap:anywhere]">
    <nav aria-label="Atalhos de período" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap @3xs/area:grid-cols-4">
      <AtalhosPeriodo opcoes={DIAS_RESULTADOS} ativo={p.ate === hoje ? DIAS_RESULTADOS.find(d => p.de === somarDias(hoje, 1 - d)) : undefined} />
      <details key={`${p.de}/${p.ate}`} className="group contents [&::details-content]:col-span-full [&::details-content]:w-full">
        <summary className={`${resumo} justify-center`}>Datas{seta}</summary>
        <form action="/admin" method="get" className="col-span-full grid w-full gap-2 sm:grid-cols-3 @xs/area:max-sm:grid-cols-2">
          <label className="min-w-0 text-sm text-beringela">De<input type="date" name="de" defaultValue={p.de} required className={estiloCampo}/></label>
          <label className="min-w-0 text-sm text-beringela">Até<input type="date" name="ate" defaultValue={p.ate} required className={estiloCampo}/></label>
          <Botao type="submit" tamanho="acao" className="self-end sm:col-auto @xs/area:max-sm:col-span-2">Ver resultados</Botao>
        </form>
      </details>
    </nav>
    <div className="text-legenda text-texto-suave tabular-nums">
      <p>{dia(p.de)} a {dia(p.ate)} · Todas as regiões</p>
      {periodoFechado && <p>Período anterior de {dia(p.anteriorDe)} a {dia(p.anteriorAte)}</p>}
      {p.aviso && <p className="mt-2 text-sm text-aviso">{p.aviso}</p>}
      {periodoFechado && !anterior && <p className="mt-2 text-sm text-aviso">Os dados do período anterior estão indisponíveis.</p>}
    </div>
    {!r ? <Aviso tipo="erro">
      Resultados indisponíveis. Tente novamente ou escolha um período menor.
      <form action="/admin" method="get" className="flex flex-wrap gap-2">
        <input type="hidden" name="de" value={p.de} />
        <input type="hidden" name="ate" value={p.ate} />
        <Botao type="submit" variante="texto" tamanho="toque" className="px-1">Tentar novamente</Botao>
        <Botao href="/admin/hoje" variante="texto" tamanho="toque" className="px-1">Ver tarefas</Botao>
      </form>
    </Aviso> : <>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <Cartao aria-labelledby="acoes-lancamento">
          <h2 id="acoes-lancamento" className={tituloSecao}>Onde agir agora</h2>
          <div className="mt-2 grid gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 @max-3xs/painel:flex-col @max-3xs/painel:items-stretch">
              <span className="flex-1 text-sm"><strong className="text-lg font-semibold text-beringela tabular-nums">{n(r.oferta.sem_anuncios)}</strong> {r.oferta.sem_anuncios === 1 ? "loja" : "lojas"} sem anúncio no ar</span>
              <Botao href="/admin/hoje" variante="secundario" tamanho="toque" className="px-2 text-sm">Ver tarefas</Botao>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 @max-3xs/painel:flex-col @max-3xs/painel:items-stretch">
              <span className="flex-1 text-sm"><strong className="text-lg font-semibold text-beringela tabular-nums">{n(r.radar.sem_proposta)}</strong> {r.radar.sem_proposta === 1 ? "pedido" : "pedidos"} do período sem proposta ativa (24 h ou mais)</span>
              <Botao href="/admin/moderacao#radar" variante="secundario" tamanho="toque" className="px-2 text-sm">Ver Radar</Botao>
            </div>
          </div>
          <dl className="mt-2 grid grid-cols-1 gap-2 border-t border-borda pt-2 @3xs/painel:grid-cols-2">
            <div><dt className="text-legenda text-texto-suave">Lojas ativas agora</dt><dd className="text-lg font-semibold text-beringela tabular-nums">{n(r.oferta.lojas)}</dd></div>
            <div><dt className="text-legenda text-texto-suave">Anúncios no ar agora</dt><dd className="text-lg font-semibold text-beringela tabular-nums">{n(r.oferta.anuncios)}</dd></div>
          </dl>
        </Cartao>
        <Cartao aria-labelledby="fatos-lancamento">
          <h2 id="fatos-lancamento" className={tituloSecao}>Fatos do período</h2>
          <dl className="divide-y divide-borda">
            <Indicador rotulo="Recebimentos confirmados" valor={(r.negocio.receita_centavos/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})} detalhe={comparacao("receita_centavos")} />
            <Indicador rotulo="Anúncios publicados" valor={n(r.negocio.publicados)} detalhe={comparacao("publicados")} />
            <Indicador rotulo="Cupons resgatados" valor={n(r.negocio.cupons)} detalhe={comparacao("cupons")} />
            <Indicador rotulo="Contatos observados" valor={n(r.negocio.contatos)} />
            <Indicador rotulo="Vendas declaradas" valor={n(r.negocio.vendas_declaradas)} />
          </dl>
          <p className="mt-1 text-legenda text-texto-suave">{!periodoFechado ? "Período aberto. Comparação indisponível." : anterior ? "Variações em relação ao período anterior." : "Comparação indisponível."}</p>
          <details className="group">
            <summary className={resumo}>Como ler estes números{seta}</summary>
            <div className="space-y-2 text-sm text-texto-suave">
              <p>Os recebimentos são da empresa em produção. Recebimentos, publicações e cupons admitem comparação com o período anterior encerrado.</p>
              <p>Contatos são cliques no WhatsApp de anúncios, sem incluir lojas. A soma diária pode misturar formas de coleta e perder registros excluídos. Não comprova vendas nem permite comparação temporal.</p>
              <p>As vendas foram declaradas pelos vendedores no período. Não há comprovação da transação nem dedução por cliques.</p>
              <AvisoSerieMetrica />
            </div>
          </details>
        </Cartao>
      </div>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <section aria-labelledby="trafego-consentido">
          <Cartao>
            <h2 id="trafego-consentido" className={tituloSecao}>Tráfego consentido</h2>
            <p className="text-legenda text-texto-suave">{r.medicao.sem_dados ? "Sem observações. Pode ter havido visitantes." : "Só inclui quem aceitou as estatísticas. Um navegador pode ser usado por várias pessoas."}</p>
            <dl className="divide-y divide-borda">
              {([["pageviews","Páginas vistas"],["navegadores","Navegadores"],["sessoes","Sessões observadas"]] as const).map(([k,label]) =>
                <Indicador key={k} rotulo={label} valor={r.medicao.sem_dados ? "Sem dados" : n(r.medicao[k])}
                  detalhe={trafego ? variacao(r.medicao[k],trafego[k]) : undefined} />)}
            </dl>
            <p className="mt-1 text-legenda text-texto-suave">{trafego ? "Variações em relação ao período anterior." : "Comparação de tráfego indisponível. Confira os critérios."}</p>
            <details className="group">
              <summary className={resumo}>Critérios de medição{seta}</summary>
              <div className="space-y-2 text-sm text-texto-suave">
                <p>Fonte interna · coorte consentida_v1. A sessão usa o armazenamento do navegador (sessionStorage) e recomeça após 30 min sem pageview enviado. Ler e interagir não reiniciam o prazo. O armazenamento pode ser copiado entre abas. Contamos sessões observadas no período, inclusive as iniciadas antes dele.</p>
                <p>Para comparar, ambos os períodos precisam estar fechados, com dados, dentro do prazo de retenção e depois da implantação confirmada.</p>
                <p>As métricas opcionais com mais de 180 dias entram na limpeza diária de Fortaleza. Os dados anteriores a {limiteRetencao && dia(limiteRetencao)} podem ter sido removidos na última limpeza bem-sucedida. Dados sem população identificada aguardam a confirmação da implantação e preservam os dias mistos. Favoritos, fatos do negócio e acumulados antigos ficam separados.</p>
                <p>Marco SQL em {r.corte ? data(r.corte) : "data não disponível"}. {r.rollout_inicio && r.rollout_fim ? `Implantação de ${data(r.rollout_inicio)} a ${data(r.rollout_fim)}.` : "Janela da implantação real não confirmada."} O dia do corte e a transição podem misturar populações. Não some os dados antigos de Visitas aos atuais.</p>
              </div>
            </details>
          </Cartao>
        </section>
        <Cartao aria-labelledby="lojas-radar">
          <h2 id="lojas-radar" className={tituloSecao}>Lojas e Radar</h2>
          <p className="mt-2 text-sm"><strong className="font-semibold tabular-nums">{n(r.ativacao.com_oferta)} de {n(r.ativacao.maduras)} lojas</strong> criadas no período há pelo menos 48 horas e ainda ativas têm anúncio no ar hoje.</p>
          <p className="mt-2 text-sm"><strong className="font-semibold tabular-nums">{n(r.radar.com_proposta)} de {n(r.radar.maduros)} pedidos</strong> criados no período há pelo menos 24 horas têm proposta ativa hoje.</p>
          <details className="group">
            <summary className={resumo}>Quem entra na contagem{seta}</summary>
            <div className="space-y-2 text-sm text-texto-suave">
              <p>O retrato atual exclui lojas suspensas ou excluídas. Falta histórico confiável para medir a primeira publicação em 48 horas.</p>
              <p>Incluímos pedidos abertos, atendidos ou encerrados. Pedidos em análise, recusados e propostas retiradas ficam de fora. Sem pedidos ou lojas elegíveis, não há taxa. Os dados não medem resposta em 24 horas, tempo até a primeira proposta nem o caminho entre telas.</p>
            </div>
          </details>
        </Cartao>
      </div>
      {partida !== undefined && (partida ? <>
        <Tabela titulo="Linha de partida por região" colunas={["Região","Contas","WhatsApp","Primeiro anúncio criado","Primeiro anúncio publicado","Lojas"]}
          linhas={[["Total do período",partida.total.contas,partida.total.whatsapp,partida.total.primeiro_anuncio_criado,partida.total.primeiro_anuncio_publicado,partida.total.lojas],
            ...partida.regioes.map(g=>[g.regiao,g.contas,g.whatsapp,g.primeiro_anuncio_criado,g.primeiro_anuncio_publicado,g.lojas])]}>
          Contas criadas, WhatsApp confirmado, primeiro anúncio criado, primeiro anúncio publicado e lojas criadas no período, por região. Entram só as contas de pessoas que não são da equipe nem administradores. Lojas são as vitrines de loja. Números pequenos aparecem como estão. Datas seguem o fuso de Fortaleza.
        </Tabela>
        <Tabela titulo="Linha de partida por dia" colunas={["Dia","Região","Contas","WhatsApp","Primeiro anúncio criado","Primeiro anúncio publicado","Lojas"]}
          linhas={partida.dias.map(g=>[dia(g.dia),g.regiao,g.contas,g.whatsapp,g.primeiro_anuncio_criado,g.primeiro_anuncio_publicado,g.lojas])}>
          Mesmas contagens por dia e região. Um dia sem movimento não aparece na lista.
        </Tabela>
      </> : <Cartao aria-labelledby="linha-partida">
        <h2 id="linha-partida" className={tituloSecao}>Linha de partida</h2>
        <Aviso tipo="erro">Linha de partida indisponível. Tente novamente ou escolha um período menor.</Aviso>
      </Cartao>)}
      <Tabela titulo="Procura sem resultado" colunas={["Categoria","Região","Buscas","Sem resultado"]} linhas={r.demanda.map(d=>[d.categoria,d.regiao,d.buscas,d.sem_resultado])}>
        Consultas textuais consentidas na busca principal por categoria e região, sem exibir os termos. O servidor precisa reconhecer a origem pública do próprio site (Referer). Filtros sem texto, acessos diretos sem Referer ou vindos de outros sites ficam fora. Até 20 grupos com cinco ou mais buscas sem resultado e cinco ou mais com resultado (ou nenhuma). Ocultamos grupos pequenos. Uma lista vazia pode indicar ausência de dados ou grupos ocultos. Não há cálculo de taxa sobre essa seleção.
      </Tabela>
      <Tabela titulo="Oferta atual por categoria e cidade" colunas={["Categoria","Cidade","Anúncios no ar"]} linhas={r.catalogo.map(c=>[c.categoria,c.cidade,c.anuncios])}>
        Até 20 combinações com menor oferta em vitrines ativas. O período escolhido não altera esta lista. Categorias sem anúncio ficam fora. Consulte Produtos e Relatórios para ampliar a seleção.
      </Tabela>
      <Tabela titulo="Origem das páginas vistas" colunas={["Origem de catálogo","Páginas vistas"]} linhas={r.origens.map(o=>[o.origem,o.pageviews])}>
        A contagem usa a origem cadastrada para as visitas com consentimento.
      </Tabela>
      <Cartao>
        <details className="group">
          <summary className={resumo}><h2 className={tituloSecao}>Qualidade e atualização</h2>{seta}</summary>
          <div className="space-y-2 text-sm text-texto-suave">
            <p>Consulta de {data(r.gerado_em)}. Datas e horários seguem o fuso de Fortaleza. Os filtros de categoria, cidade e região ficam nas telas específicas.</p>
            <p>Última visita consentida global em {r.ultima_visita ? data(r.ultima_visita) : "data desconhecida"}. A data não garante o funcionamento da coleta. Latência, falhas de registro e custos de campanha estão indisponíveis.</p>
            <p>Campanhas livres não são atribuídas. GA4 e Meta ficam fora dos totais. Relatórios, captação, Radar e pagamentos mantêm suas fontes e permissões. Histórico preservado, sem exportação de dados pessoais nesta tela.</p>
          </div>
        </details>
      </Cartao>
    </>}
    <Cartao>
      <details className="group">
        <summary className={resumo}><h2 className={tituloSecao}>Medição externa</h2>{seta}</summary>
        <PreparacaoGa4 />
      </details>
    </Cartao>
  </div>;
}
