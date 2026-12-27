import type { ReactNode } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { LinkArea } from "@/components/admin/link-area";
import { exigirAdmin, eSuperAdmin } from "@/lib/admin/auth";
import { inteiro, quando, reais } from "@/lib/admin/formato";
import { linkSeguro, NOME_AMBIENTE } from "@/lib/admin/pagamentos";
import { OPCOES_FIXAS, tipoDaChave } from "@/lib/admin/config";
import { asaasConfigurado, webhookConfigurado } from "@/lib/asaas";
import { linkAnuncio } from "@/lib/formato";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { FormConfig } from "../configuracoes/form-config";
import {
  BotaoCancelarDestaque,
  BotaoRemoverPrecoRegiao,
  FormCortesia,
  FormCreditos,
  FormPrecoRegiao,
  FormTipoDestaque,
} from "./formularios";
import type { ResultadoDestaque, TipoDestaque } from "@/lib/tipos-destaques";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Destaques" };

// Tela 10 · Destaques: tipos (preço, dias, vagas, ativo, ordem), créditos por plano,
// prazos, destaques ativos com resultado, cortesia e pagamentos esperando.
// Só admin (exigirAdmin + RLS e_admin no banco). Toda mudança vai para o histórico.

const CHAVES_CONFIG = [
  "destaque.reserva_minutos",
  "destaque.cancelar_pendente_horas",
  "destaque.subir_intervalo_horas",
  "destaque.subir_resultado_dias",
  "destaque.pendentes_max",
  "destaque.reserva_renovacoes_max",
  "destaque.reservas_max_por_vendedor",
  "cobranca.vencimento_dias",
  "cobranca.consulta_intervalo_segundos",
];

const ORIGEM: Record<string, string> = { pago: "Pago", credito: "Crédito do plano", cortesia: "Cortesia" };

type Config = { id: string; chave: string; valor: unknown; descricao: string | null; atualizado_em: string };
type PrecoRegiao = { id: string; tipo: TipoDestaque["slug"]; microrregiao_id: string; preco_centavos: number | null; dias: number | null };
type Pagamento = {
  id: string;
  valor_centavos: number;
  asaas_criacoes: { ambiente: "producao" | "sandbox" } | null;
  link_pagamento: string | null;
  vitrines_lojas: { nome: string } | null;
};
type Devolver = Pagamento & {
  pago_em: string | null;
  devolver_motivo: string;
};
type Pendente = Pagamento & {
  forma: string | null;
  criado_em: string;
  asaas_cobranca_id: string | null;
  destaques: LinhaPendente | LinhaPendente[] | null;
};
type LinhaPendente = { id: string; tipo: string; status: string; reservado_ate: string | null };

const LIMITE_RESULTADOS = 200;
const LIMITE_PAGAMENTOS = 50;
const LIMITE_HISTORICO = 30;

function Grupo({ id, titulo, quantidade, alerta, children }: {
  id: string;
  titulo: ReactNode;
  quantidade?: number;
  alerta?: boolean;
  children: ReactNode;
}) {
  return (
    <details id={id} className="group/item scroll-mt-3 py-1">
      <summary className="flex min-h-toque cursor-pointer list-none flex-wrap items-center justify-end gap-x-2 py-1 font-semibold text-beringela hover:bg-fundo [&::-webkit-details-marker]:hidden">
        <span className={quantidade == null ? "min-w-0 flex-1" : "min-w-0 flex-1 @max-3xs/painel:basis-full"}>{titulo}</span>
        {quantidade != null && <Badge variant={alerta ? "warning" : "secondary"}>{inteiro(quantidade)}</Badge>}
        <ChevronDown aria-hidden className="size-4 shrink-0 group-open/item:rotate-180" />
      </summary>
      <div className="space-y-2 pt-2 pb-1">{children}</div>
    </details>
  );
}

function Ambiente({ pagamento }: { pagamento: Pagamento }) {
  const origem = pagamento.asaas_criacoes?.ambiente ?? "sem_origem";
  return <Badge variant={origem === "producao" ? "outline" : "warning"}>{origem === "sandbox" ? "Teste" : NOME_AMBIENTE[origem]}</Badge>;
}

function LinkAsaas({ link }: { link: string | null }) {
  const href = linkSeguro(link);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-toque items-center gap-1 text-sm font-semibold text-laranja-escuro underline underline-offset-4">
      Ver no Asaas <ExternalLink className="size-4 shrink-0" aria-hidden /><span className="sr-only"> (nova aba)</span>
    </a>
  );
}

export default async function DestaquesAdminPage() {
  const { supabase } = await exigirAdmin();
  const [master, tiposRes, creditosRes, planosRes, configsRes, ativosRes, pendentesRes, precosRes, regioesRes, devolverRes] = await Promise.all([
    eSuperAdmin(supabase),
    supabase.from("destaque_tipos").select("slug, nome, descricao, preco_centavos, dias, vagas_por_regiao, alvo, ativo, ordem, atualizado_em").order("ordem"),
    supabase.from("destaque_creditos_plano").select("plano_codigo, tipo, quantidade_mes"),
    supabase.from("planos").select("codigo, nome, ordem").order("ordem"),
    supabase.from("configuracoes").select("id, chave, valor, descricao, atualizado_em").in("chave", [...CHAVES_CONFIG, "asaas.ambiente"]).is("microrregiao_id", null),
    supabase.rpc("resultados_destaques", { p_anuncio_id: null, p_todos: true, p_limite: LIMITE_RESULTADOS }),
    supabase
      .from("pagamentos")
      .select("id, valor_centavos, forma, criado_em, asaas_cobranca_id, link_pagamento, asaas_criacoes(ambiente), vitrines_lojas(nome), destaques(id, tipo, status, reservado_ate)")
      .eq("tipo", "destaque")
      .eq("status", "pendente")
      .order("criado_em", { ascending: false })
      .limit(LIMITE_PAGAMENTOS),
    supabase.from("destaque_precos_regiao").select("id, tipo, microrregiao_id, preco_centavos, dias"),
    supabase.from("microrregioes").select("id, nome").order("nome"),
    supabase
      .from("pagamentos")
      .select("id, valor_centavos, pago_em, devolver_motivo, link_pagamento, asaas_criacoes(ambiente), vitrines_lojas(nome)")
      .eq("tipo", "destaque")
      .eq("status", "pago")
      .not("devolver_motivo", "is", null)
      .order("pago_em", { ascending: false })
      .limit(LIMITE_PAGAMENTOS),
  ]);

  const tipos = (tiposRes.data ?? []) as TipoDestaque[];
  const nomeTipo = new Map(tipos.map((t) => [t.slug, t.nome]));
  const creditos = Object.fromEntries((creditosRes.data ?? []).map((c) => [`${c.plano_codigo}:${c.tipo}`, c.quantidade_mes as number]));
  const configs = ((configsRes.data ?? []) as Config[]).sort((a, b) => CHAVES_CONFIG.indexOf(a.chave) - CHAVES_CONFIG.indexOf(b.chave));
  // O ambiente do Asaas só aparece como leitura aqui; quem troca é o administrador principal, na tela de configurações.
  const todos = ((ativosRes.data ?? []) as ResultadoDestaque[]).map((r) => ({
    ...r,
    visualizacoes: Number(r.visualizacoes ?? 0),
    cliques_whatsapp: Number(r.cliques_whatsapp ?? 0),
  }));
  const ativos = todos.filter((r) => r.status === "ativo");
  const pendentes = (pendentesRes.data ?? []) as unknown as Pendente[];
  const precosRegiao = (precosRes.data ?? []) as PrecoRegiao[];
  const regioes = (regioesRes.data ?? []) as { id: string; nome: string }[];
  const nomeRegiao = new Map(regioes.map((r) => [r.id, r.nome]));
  const devolver = (devolverRes.data ?? []) as unknown as Devolver[];
  const somaVis = ativos.reduce((s, r) => s + r.visualizacoes, 0);
  const somaCli = ativos.reduce((s, r) => s + r.cliques_whatsapp, 0);
  const temAsaas = asaasConfigurado();
  const temWebhook = webhookConfigurado();
  const ambiente = configs.find((c) => c.chave === "asaas.ambiente")?.valor;

  const historico = todos.filter((r) => r.status === "encerrado" || r.status === "cancelado").slice(0, LIMITE_HISTORICO);
  const planos = (planosRes.data ?? []).filter((p) => master || p.codigo !== "promocional");
  const opcoes = tipos.map(({ slug, nome, dias }) => ({ slug, nome, dias }));
  const falhas = [
    ativosRes.error && "resultados",
    pendentesRes.error && "pedidos pendentes",
    devolverRes.error && "devoluções",
    tiposRes.error && "tipos de destaque",
    (precosRes.error || regioesRes.error) && "preços por região",
    (creditosRes.error || planosRes.error) && "créditos dos planos",
    configsRes.error && "prazos e ambiente do Asaas",
  ].filter(Boolean);
  const emProducao = ambiente === "producao";

  return (
    <div className="space-y-3 [overflow-wrap:anywhere] [&_.olaki-acao]:max-w-full">
      <div className="flex flex-wrap items-start justify-between gap-x-2">
        <Titulo>Destaques</Titulo>
        <Badge variant={emProducao ? "success" : "warning"}>
          Asaas atual · {emProducao ? "Produção" : ambiente === "sandbox" ? "Teste" : "Ambiente desconhecido"}
        </Badge>
      </div>
      {falhas.length > 0 && (
        <Aviso tipo="erro">
          Não foi possível consultar {falhas.join(", ")}. {" "}
          <a href="/admin/destaques" className="inline-flex min-h-toque items-center font-semibold underline">Tentar novamente</a>
        </Aviso>
      )}
      {(!temAsaas || !temWebhook) && (
        <Aviso tipo="erro">
          {!temAsaas && "Falta a chave do Asaas para receber pagamentos. "}
          {!temWebhook && "Falta o token para receber avisos de pagamento."}
          {" "}Confira a integração em Prazos e cobrança.
        </Aviso>
      )}

      <div className="grid items-start gap-3 lg:grid-cols-2">
        {(!ativosRes.error || !pendentesRes.error || devolver.length > 0 || tipos.length > 0) && (
          <Cartao className="py-2 @max-3xs/area:px-2">
            <h2 className="text-lg font-semibold text-beringela">
              <span className="@max-3xs/painel:hidden">Acompanhamento</span>
              <span className="hidden @max-3xs/painel:inline">Resumo</span>
            </h2>
            {!ativosRes.error && (
              <dl aria-label="Resultados dos destaques ativos" className="grid grid-cols-1 gap-2 border-b border-borda py-2 @3xs/painel:grid-cols-3">
                {([
                  ["Ativos", ativos.length],
                  ["Visualizações", somaVis],
                  ["Cliques no WhatsApp", somaCli],
                ] as const).map(([nome, valor]) => (
                  <div key={nome} className="flex flex-col-reverse justify-end">
                    <dt className="text-legenda text-texto-suave">{nome}</dt>
                    <dd className="text-xl font-semibold text-beringela tabular-nums">{inteiro(valor)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {todos.length === LIMITE_RESULTADOS && (
              <p className="pt-2 text-sm text-texto-suave">Resumo e histórico limitados a {LIMITE_RESULTADOS} destaques, com prioridade para os ativos.</p>
            )}
            <div className="divide-y divide-borda">
              {devolver.length > 0 && (
                <Grupo id="devolucoes" quantidade={devolver.length} alerta titulo={
                  <span className="text-perigo">
                    Devoluções pendentes
                    <span className="block text-legenda font-normal">Pagamento recebido sem ativar o destaque.</span>
                  </span>
                }>
                  <p className="text-sm text-texto-suave">Confira o ambiente antes de devolver no Asaas. O pedido sai da lista após a confirmação.</p>
                  {devolver.length === LIMITE_PAGAMENTOS && <p className="text-legenda text-texto-suave">Até {LIMITE_PAGAMENTOS} devoluções recentes.</p>}
                  <ul className="divide-y divide-borda">
                    {devolver.map((p) => (
                      <li key={p.id} className="py-2 text-sm">
                        <p className="flex flex-wrap justify-between gap-x-2 font-semibold text-beringela">
                          <span>{p.vitrines_lojas?.nome ?? "Vendedor"}</span>
                          <span className="text-lg font-bold tabular-nums">{reais(p.valor_centavos)}</span>
                        </p>
                        <Ambiente pagamento={p} />
                        <p className="text-texto-suave">{p.devolver_motivo}{p.pago_em && ` · Pago em ${quando(p.pago_em)}`}</p>
                        <LinkAsaas link={p.link_pagamento} />
                      </li>
                    ))}
                  </ul>
                </Grupo>
              )}
              {!pendentesRes.error && (
                <Grupo id="cobranca" titulo="Aguardando pagamento" quantidade={pendentes.length}>
                  {pendentes.length === LIMITE_PAGAMENTOS && <p className="text-legenda text-texto-suave">Até {LIMITE_PAGAMENTOS} pedidos recentes.</p>}
                  {pendentes.length === 0 ? (
                    <Vazio titulo="Nenhum pedido pendente" className="border-0 p-1">
                      <Botao href="/admin/pagamentos" variante="texto" tamanho="toque">Ver pagamentos</Botao>
                    </Vazio>
                  ) : (
                    <ul className="divide-y divide-borda">
                      {pendentes.map((p) => {
                        const d = Array.isArray(p.destaques) ? p.destaques[0] : p.destaques;
                        const reserva = d?.reservado_ate && new Date(d.reservado_ate).getTime() > Date.now();
                        return (
                          <li key={p.id} className="space-y-1 py-2 text-sm">
                            <p className="flex flex-wrap justify-between gap-x-2 font-semibold text-beringela">
                              <span>{p.vitrines_lojas?.nome ?? "Vendedor"}</span>
                              <span className="text-lg font-bold tabular-nums">{reais(p.valor_centavos)}</span>
                            </p>
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span>{d ? nomeTipo.get(d.tipo as TipoDestaque["slug"]) ?? "Destaque" : "Destaque"} · {p.forma === "pix" ? "Pix" : p.forma === "cartao" ? "Cartão" : p.forma === "boleto" ? "Boleto" : "Forma a escolher"}</span>
                              <Ambiente pagamento={p} />
                            </p>
                            <p className="text-legenda text-texto-suave">
                              Pedido em {quando(p.criado_em)}
                              {reserva && ` · Vaga até ${quando(d.reservado_ate)}`}
                              {!p.asaas_cobranca_id && " · Sem cobrança no Asaas"}
                            </p>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <LinkAsaas link={p.link_pagamento} />
                              {d?.status === "aguardando_pagamento" && <BotaoCancelarDestaque id={d.id} texto="Cancelar pedido" />}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </Grupo>
              )}
              {!ativosRes.error && (
                <Grupo id="ativos" titulo="Destaques ativos" quantidade={ativos.length}>
                  {ativos.length === 0 ? (
                    <Vazio titulo="Nenhum destaque ativo" className="border-0 p-1">
                      <Botao href="#tipos" variante="texto" tamanho="toque">Ver tipos de destaque</Botao>
                    </Vazio>
                  ) : (
                    <ul className="divide-y divide-borda">
                      {ativos.map((r) => (
                        <li key={r.id} className="space-y-1 py-2 text-sm">
                          {r.anuncio_id ? (
                            <Link prefetch={false} href={linkAnuncio(r.anuncio_id, r.anuncio_titulo, r.anuncio_slug)} className="inline-flex min-h-toque min-w-toque items-center font-semibold text-beringela underline underline-offset-4">
                              {r.anuncio_titulo ?? "Anúncio"}
                            </Link>
                          ) : <p className="font-semibold text-beringela">{r.vitrine_nome}</p>}
                          <p>{r.tipo_nome} · {ORIGEM[r.origem] ?? r.origem}{r.origem === "pago" && ` · ${reais(r.preco_centavos)}`}{r.anuncio_id && ` · ${r.vitrine_nome}`}</p>
                          <p className="text-legenda text-texto-suave">{quando(r.inicio)} até {quando(r.fim)}</p>
                          {r.motivo && <p className="text-sm text-texto-suave">{r.motivo}</p>}
                          <p className="font-semibold tabular-nums">{inteiro(r.visualizacoes)} visualizações · {inteiro(r.cliques_whatsapp)} cliques no WhatsApp</p>
                          <BotaoCancelarDestaque id={r.id} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Grupo>
              )}
              {historico.length > 0 && (
                <Grupo id="historico" titulo="Encerrados e cancelados" quantidade={historico.length}>
                  {historico.length === LIMITE_HISTORICO && <p className="text-legenda text-texto-suave">Até {LIMITE_HISTORICO} destaques recentes.</p>}
                  <ul className="divide-y divide-borda">
                    {historico.map((r) => (
                      <li key={r.id} className="py-2 text-sm">
                        <p className="font-semibold text-beringela">{r.anuncio_id ? r.anuncio_titulo ?? "Anúncio" : r.vitrine_nome}</p>
                        <p>{r.tipo_nome} · {r.status === "encerrado" ? "Encerrado" : "Cancelado"}{r.motivo && ` · ${r.motivo}`}</p>
                        <p className="text-legenda text-texto-suave">{inteiro(r.visualizacoes)} visualizações · {inteiro(r.cliques_whatsapp)} cliques no WhatsApp</p>
                      </li>
                    ))}
                  </ul>
                </Grupo>
              )}
              {tipos.length > 0 && (
                <Grupo id="cortesias" titulo="Dar cortesia">
                  <FormCortesia tipos={opcoes} />
                </Grupo>
              )}
            </div>
          </Cartao>
        )}

        <Cartao className="py-2">
          <h2 id="tipos" className="scroll-mt-3 text-lg font-semibold text-beringela">Tipos e preços</h2>
          <div className="divide-y divide-borda">
            {tipos.map((t) => (
              <Grupo key={t.slug} id={`tipo-${t.slug}`} titulo={
                <span className="flex flex-wrap items-center justify-between gap-x-2">
                  <span>
                    {t.nome} {!t.ativo && <Badge variant="secondary">Inativo</Badge>}
                    <span className="block text-legenda font-normal text-texto-suave">
                      {t.alvo === "loja" ? "Loja" : "Anúncio"}
                      {t.vagas_por_regiao && ` · ${t.vagas_por_regiao} ${t.vagas_por_regiao === 1 ? "vaga" : "vagas"} por região`}
                    </span>
                  </span>
                  <span className="text-lg font-bold tabular-nums">
                    {t.preco_centavos ? reais(t.preco_centavos) : "Grátis"}
                    <span className="block text-legenda font-normal text-texto-suave">
                      {t.dias ? `${t.dias} ${t.dias === 1 ? "dia" : "dias"}` : "Uma vez"}
                    </span>
                  </span>
                </span>
              }>
                <FormTipoDestaque tipo={t} />
              </Grupo>
            ))}
            {!tipos.length && !tiposRes.error && (
              <Vazio titulo="Nenhum tipo de destaque cadastrado" className="border-0 p-1">
                <LinkArea href="/admin/configuracoes" className={classesBotao("texto", false, "max-w-full", "toque")}>Ver configurações</LinkArea>
              </Vazio>
            )}
            {tipos.length > 0 && !precosRes.error && !regioesRes.error && (
              <Grupo id="regioes" titulo="Preço e dias por região" quantidade={precosRegiao.length}>
                <p className="text-sm text-texto-suave">Preencha o preço ou os dias. Campos vazios seguem o padrão do tipo. As vagas valem para todas as regiões.</p>
                {precosRegiao.length > 0 && (
                  <ul className="divide-y divide-borda">
                    {precosRegiao.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0">
                          <p className="font-semibold text-beringela">{nomeRegiao.get(p.microrregiao_id) ?? "Região"} · {nomeTipo.get(p.tipo) ?? p.tipo}</p>
                          <p className="text-texto-suave">
                            {p.preco_centavos == null ? "Preço padrão" : p.preco_centavos ? reais(p.preco_centavos) : "Grátis"}
                            {p.tipo !== "subir" && ` · ${p.dias != null ? `${p.dias} dias` : "Dias padrão"}`}
                          </p>
                        </div>
                        <BotaoRemoverPrecoRegiao id={p.id} />
                      </li>
                    ))}
                  </ul>
                )}
                {regioes.length > 0 ? <FormPrecoRegiao tipos={opcoes} regioes={regioes} /> : (
                  <Vazio titulo="Nenhuma região cadastrada" className="border-0 p-1">
                    <Botao href="/admin/regioes" variante="texto" tamanho="toque">Ver regiões</Botao>
                  </Vazio>
                )}
              </Grupo>
            )}
            {tipos.length > 0 && !creditosRes.error && !planosRes.error && (
              <Grupo id="creditos" titulo="Créditos por plano">
                {planos.length > 0 ? (
                  <>
                    <p className="text-sm text-texto-suave">Os créditos voltam no dia 1º de cada mês. Para não dar créditos, use zero.</p>
                    <FormCreditos planos={planos} tipos={opcoes} creditos={creditos} />
                  </>
                ) : (
                  <Vazio titulo="Nenhum plano disponível" className="border-0 p-1">
                    <Botao href="/admin/planos" variante="texto" tamanho="toque">Ver planos</Botao>
                  </Vazio>
                )}
              </Grupo>
            )}
            <Grupo id="prazos" titulo="Prazos e cobrança">
              <p className="text-sm text-texto-suave">
                Chave do Asaas {temAsaas ? "configurada" : "ausente"} · Token de avisos {temWebhook ? "configurado" : "ausente"}
              </p>
              {(!temAsaas || !temWebhook) && <p className="text-sm text-texto-suave">Peça à equipe técnica para conferir as chaves do Asaas no servidor.</p>}
              <p className="text-sm text-texto-suave">Destaques pagos recebem a etiqueta Patrocinado. As alterações ficam no histórico.</p>
              {configs.filter((c) => c.chave !== "asaas.ambiente").map((c) => (
                <section key={c.id} className="border-t border-borda pt-2">
                  <h3 className="text-sm font-semibold text-beringela">{c.descricao ?? c.chave}</h3>
                  <FormConfig id={c.id} chave={c.chave} tipo={tipoDaChave(c.chave, c.valor)} valor={c.valor} opcoes={OPCOES_FIXAS[c.chave]} versao={c.atualizado_em} />
                </section>
              ))}
              <LinkArea href="/admin/configuracoes?grupo=planos" className={classesBotao("texto", false, "max-w-full", "toque")}>Ver prazos por região</LinkArea>
            </Grupo>
          </div>
        </Cartao>
      </div>
    </div>
  );
}
