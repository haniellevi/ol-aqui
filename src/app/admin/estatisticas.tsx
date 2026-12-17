import type { SupabaseClient } from "@supabase/supabase-js";
import { ChevronDown } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { classesBotao } from "@/components/ui/botao";
import { Aviso, Cartao, Numero } from "@/components/admin/ui";
import { hojeFortaleza } from "@/lib/admin/relatorios";
import { ehUuid } from "@/lib/formato";
import { FiltrosEstatisticas, type PeriodoEstatisticas } from "./filtros-estatisticas";

export type ParametrosEstatisticas = Record<string, string | string[] | undefined>;

const campos = [
  "anuncios_no_ar", "anuncios_publicados", "usuarios_cadastrados", "usuarios_novos",
  "clientes_radar_atendidos", "pedidos_criados", "pedidos_com_proposta", "contatos_solicitados",
  "propostas_total", "propostas_com_valor", "propostas_centavos",
  "receita_centavos", "receita_planos_centavos", "receita_avulsos_centavos", "receita_destaques_centavos",
  "recebimentos_sem_origem", "recebimentos_sem_origem_centavos",
] as const;

type Indicadores = Record<(typeof campos)[number], bigint> & { primeiro_ano: number };

function lerIndicadores(data: unknown): Indicadores | null {
  if (!Array.isArray(data) || data.length !== 1 || !data[0]) return null;
  const linha = data[0] as Record<string, unknown>;
  const primeiro_ano = Number(linha.primeiro_ano);
  if (!Number.isInteger(primeiro_ano) || primeiro_ano < 1) return null;
  const valores: Partial<Indicadores> = { primeiro_ano };
  for (const campo of campos) {
    const valor = linha[campo];
    if (typeof valor === "number" && Number.isSafeInteger(valor) && valor >= 0) valores[campo] = BigInt(valor);
    else if (typeof valor === "string" && /^\d+$/.test(valor)) valores[campo] = BigInt(valor);
    else return null;
  }
  return valores as Indicadores;
}

const contagem = (n: bigint) => n.toLocaleString("pt-BR");
function moeda(n: bigint) {
  return `R$ ${contagem(n / BigInt(100))},${String(n % BigInt(100)).padStart(2, "0")}`;
}

function Grupo({ titulo, linhas, children }: { titulo: string; linhas: [string, string][]; children?: React.ReactNode }) {
  return (
    <details className="group/dados">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 font-semibold text-beringela [&::-webkit-details-marker]:hidden">
        {titulo}
        <ChevronDown className="size-4 shrink-0 group-open/dados:rotate-180" aria-hidden />
      </summary>
      <dl className="divide-y divide-borda border-t border-borda">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 [overflow-wrap:anywhere]">
            <dt className="text-sm text-texto-suave">{rotulo}</dt>
            <dd className="font-semibold text-beringela tabular-nums">{valor}</dd>
          </div>
        ))}
      </dl>
      {children && <p className="pb-2 text-sm text-texto-suave">{children}</p>}
    </details>
  );
}

function IndicadoresDoPeriodo({ n }: { n: Indicadores }) {
  return (
    <Cartao className="mt-2 divide-y divide-borda py-1 [&>details+details]:mt-2">
      <Grupo titulo="Anúncios e usuários" linhas={[
        ["Anúncios no ar agora", contagem(n.anuncios_no_ar)],
        ["Publicados no período", contagem(n.anuncios_publicados)],
        ["Total de usuários cadastrados", contagem(n.usuarios_cadastrados)],
        ["Novos usuários no período", contagem(n.usuarios_novos)],
      ]} />
      <Grupo titulo="Atividade no Radar" linhas={[
        ["Clientes atendidos", contagem(n.clientes_radar_atendidos)],
        ["Pedidos feitos", contagem(n.pedidos_criados)],
        ["Pedidos com oferta", contagem(n.pedidos_com_proposta)],
        ["Contatos solicitados", contagem(n.contatos_solicitados)],
        ["Propostas enviadas", contagem(n.propostas_total)],
        ["Com valor", contagem(n.propostas_com_valor)],
        ["Sem valor informado", contagem(n.propostas_total - n.propostas_com_valor)],
        ["Valor ofertado", moeda(n.propostas_centavos)],
      ]}>
        Cada cliente com oferta ativa conta uma vez. Contatos são escolhas de proposta para abrir o WhatsApp.
        O valor ofertado soma o último valor de cada proposta enviada no período e indica a movimentação aproximada.
      </Grupo>
      <Grupo titulo="Faturamento da empresa" linhas={[
        ["Planos", moeda(n.receita_planos_centavos)],
        ["Anúncios avulsos", moeda(n.receita_avulsos_centavos)],
        ["Destaques", moeda(n.receita_destaques_centavos)],
        ["Total recebido", moeda(n.receita_centavos)],
      ]}>
        O total inclui apenas pagamentos confirmados em produção, pela data do pagamento.
      </Grupo>
    </Cartao>
  );
}

export async function Estatisticas({ supabase, params }: { supabase: SupabaseClient; params: ParametrosEstatisticas }) {
  const hoje = hojeFortaleza();
  const [anoAtual, mesAtual] = hoje.split("-").map(Number);
  const um = (chave: string) => (Array.isArray(params[chave]) ? params[chave][0] : params[chave]) ?? "";
  const periodoUrl = um("periodo");
  const periodo: PeriodoEstatisticas = periodoUrl === "ano" || periodoUrl === "historico" ? periodoUrl : "mes";
  const anoUrl = Number(um("ano") || anoAtual);
  const ano = Number.isInteger(anoUrl) && anoUrl >= 1 && anoUrl <= anoAtual && periodo !== "historico" ? anoUrl : anoAtual;
  const mesUrl = Number(um("mes") || mesAtual);
  const mesMax = ano === anoAtual ? mesAtual : 12;
  const mes = Number.isInteger(mesUrl) && mesUrl >= 1 && mesUrl <= mesMax && periodo === "mes" ? mesUrl : Math.min(mesAtual, mesMax);
  const dataReferencia = `${String(ano).padStart(4, "0")}-${String(periodo === "ano" ? 1 : mes).padStart(2, "0")}-01`;
  const regiaoUrl = um("regiao");
  const regiao = ehUuid(regiaoUrl) ? regiaoUrl.toLowerCase() : null;
  let lojas = supabase.from("vitrines_lojas").select("id, anuncios!inner(id)", { count: "exact", head: true })
    .eq("tipo", "loja").eq("status", "ativa").eq("anuncios.status", "ativo");
  if (regiao) lojas = lojas.eq("microrregiao_id", regiao);
  const [regioesR, dadosR, lojasR] = await Promise.all([
    supabase.from("microrregioes").select("id, nome").order("nome"),
    !regiaoUrl || regiao ? supabase.rpc("admin_estatisticas", {
      p_periodo: periodo,
      p_referencia: periodo === "historico" ? null : dataReferencia,
      p_regiao: regiao,
    }) : Promise.resolve(null),
    lojas,
  ]);
  const regioes = (regioesR.data ?? []) as { id: string; nome: string }[];
  const nomeRegiao = regiao ? regioes.find((r) => r.id === regiao)?.nome : "Todas as regiões";
  const indicadores = dadosR && !dadosR.error ? lerIndicadores(dadosR.data) : null;
  const rotuloPeriodo = periodo === "historico" ? "Histórico completo" : periodo === "ano" ? String(ano) : new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${dataReferencia}T00:00:00Z`));

  const regiaoInvalida = !!regiaoUrl && (!regiao || !nomeRegiao);
  const repetir = new URLSearchParams({ periodo });
  if (regiao) repetir.set("regiao", regiao);
  if (periodo !== "historico") repetir.set("ano", String(ano));
  if (periodo === "mes") repetir.set("mes", String(mes));

  return (
    <section className="mb-4" aria-labelledby="estatisticas-titulo">
      <h2 id="estatisticas-titulo" className="sr-only">Indicadores do período</h2>
      {!regioesR.error && (
        <FiltrosEstatisticas resumo={regiaoInvalida ? "Selecione uma região" : `${nomeRegiao} · ${rotuloPeriodo}`}
          aberto={regiaoInvalida || !indicadores} key={`${periodo}/${ano}/${mes}/${regiao ?? ""}`} periodoInicial={periodo} anoInicial={ano} mesInicial={mes}
          anoAtual={anoAtual} mesAtual={mesAtual} primeiroAno={Math.min(ano, indicadores?.primeiro_ano ?? anoAtual)}
          regiao={nomeRegiao ? regiao : null} regioes={regioes} />
      )}
      {regioesR.error ? (
        <Aviso tipo="erro">
          Não foi possível carregar as regiões.
          <a className={classesBotao("secundario", false, "mt-2 justify-self-start", "toque")} href={`/admin?${repetir}`}>Tentar novamente</a>
        </Aviso>
      ) : regiaoInvalida ? (
        <Aviso tipo="erro">Região inválida. Escolha uma região disponível e aplique o filtro novamente.</Aviso>
      ) : !indicadores ? (
        <Aviso tipo="erro">Não foi possível carregar os resultados. Toque em Aplicar filtros para tentar de novo.</Aviso>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 max-[19rem]:grid-cols-1 xl:grid-cols-4">
            <Numero rotulo="Lojas com anúncio" valor={lojasR.error ? "Indisponível" : (lojasR.count ?? 0).toLocaleString("pt-BR")} detalhe="No ar agora" />
            <Numero rotulo="Anúncios no ar" valor={contagem(indicadores.anuncios_no_ar)} detalhe="Situação atual" />
            <Numero rotulo="Contatos solicitados" valor={contagem(indicadores.contatos_solicitados)} detalhe="Radar, no período" />
            <Numero rotulo="Total recebido" valor={moeda(indicadores.receita_centavos)} detalhe="Produção, no período" />
          </div>
          {indicadores.recebimentos_sem_origem > BigInt(0) && (
            <Alert role="status" variant="warning" className="mt-2 text-sm [overflow-wrap:anywhere]">
              <p><strong>Recebimentos a conferir.</strong> {moeda(indicadores.recebimentos_sem_origem_centavos)} em {contagem(indicadores.recebimentos_sem_origem)} pagamentos com ambiente desconhecido. Esse valor fica fora do total confirmado.</p>
            </Alert>
          )}
          <IndicadoresDoPeriodo n={indicadores} />
        </>
      )}
    </section>
  );
}
