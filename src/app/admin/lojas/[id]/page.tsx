import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { exigirTela } from "@/lib/admin/equipe";
import { inteiro, quando } from "@/lib/admin/formato";
import { ehUuid, linkLoja, telefone } from "@/lib/formato";
import { LINK_ADMIN_ANUNCIOS, LINK_ADMIN_LOJAS, LINK_ADMIN_PAGAMENTOS } from "@/lib/rotas";
import type { LojaAdmin } from "@/lib/tipos-cobranca";
import { FormAcaoLoja } from "../formularios";
import { localidadesGestao } from "@/lib/admin/gestao-dados";
import type { LojaGestao } from "@/lib/admin/gestao";
import { HistoricoGestao } from "@/components/admin/historico-gestao";
import { FormGestaoLoja } from "../gestao-formularios";
import { FormLixeiraLoja } from "../../lixeira/formularios";
import type { Lixeira } from "@/lib/admin/lixeira";
import { FormArquivoLoja } from "./arquivo";
import { FormCortesiaRadar } from "./cortesia-radar";
import { cortesiaRadarAtiva } from "@/lib/admin/cortesia-radar";
import { eSuperAdmin } from "@/lib/admin/auth";
import { Botao, classesBotao } from "@/components/ui/botao";
import { escolherLoja } from "@/app/(conta)/_loja/actions";
import { FormCancelarConviteDono, FormConvidarDono } from "../montagem-formularios";
import { Secao } from "../secao";
import { voltarParaLojas } from "../voltar";

export const metadata = { title: "Ficha da loja" };

type Ficha = {
  atualizado_em: string;
  verificacao: string;
  anuncios: number;
  gerentes: number | null;
  convites: number | null;
  pagamentos: number | null;
  cobrancas_pendentes: number;
  destaques_pagos: number;
  congelados: number;
  historico: { id: string; acao: string; motivo: string; criado_em: string; operador: string | null }[] | null;
};

const SITUACAO = {
  teste: "Em teste", teste_vencido: "Teste vencido", ativa: "Plano em dia", vencida: "Plano vencido",
  gratis: "Grátis", inadimplente: "Inadimplente", suspensa: "Suspensa", arquivada: "Arquivada", excluida: "Na lixeira",
  montagem: "Em montagem",
};
const VERIFICACAO: Record<string, string> = {
  pendente: "Pendente", aprovada: "Aprovada", correcao: "Correção solicitada", recusada: "Recusada",
};
const ACOES: Record<string, string> = {
  arquivar: "Loja arquivada", restaurar: "Loja restaurada", suspender: "Loja suspensa", reativar: "Loja reativada",
  cortesia: "Cortesia concedida", trocar_plano: "Plano trocado", dar_selo: "Selo concedido", tirar_selo: "Selo removido",
  verificacao_aprovada: "Verificação aprovada", verificacao_correcao: "Correção solicitada", verificacao_recusada: "Verificação recusada",
};

export default async function FichaLojaPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ voltar?: string | string[] }>;
}) {
  const { supabase, papel } = await exigirTela("lojas");
  const [{ id }, busca] = await Promise.all([params, searchParams]);
  const lista = voltarParaLojas(busca.voltar);
  if (!ehUuid(id)) notFound();
  const admin = papel === "administrador";
  const podeOperar = admin || papel === "suporte";
  const [lojas, fichaR, planos, regiao, gestaoR, locais, lixeiraR, superAdmin, conviteR, cortesiaR] = await Promise.all([
    supabase.rpc("admin_lojas", { p_busca: id, p_limite: 1 }),
    supabase.rpc("admin_ficha_loja", { p_loja: id }),
    admin ? supabase.from("planos").select("codigo, nome").neq("codigo", "promocional").order("ordem") : Promise.resolve({ data: [], error: null }),
    supabase.from("microrregioes").select("id, nome"),
    admin ? supabase.rpc("admin_loja_detalhe", { p_id: id }) : Promise.resolve({data:null,error:null}),
    admin ? localidadesGestao(supabase) : Promise.resolve(null),
    admin ? supabase.rpc("admin_lixeira") : Promise.resolve({ data: null, error: null }),
    admin ? eSuperAdmin(supabase) : Promise.resolve(false),
    // P5c: convite pendente do dono (só o super admin recebe linha).
    admin ? supabase.rpc("super_convite_dono_pendente", { p_loja: id }).maybeSingle<{ final_telefone: string; expira_em: string }>()
      : Promise.resolve({ data: null, error: null }),
    // Cortesia do Radar: tabela sem leitura direta; só administrador, lida no servidor.
    admin ? cortesiaRadarAtiva(id) : Promise.resolve({ cortesia: null, erro: false }),
  ]);

  const link = classesBotao("texto", false, "px-1 text-sm", "toque");
  const voltar = <a href={lista} className={link}><ArrowLeft aria-hidden className="size-4" />Lojas</a>;
  if (lojas.error || fichaR.error) {
    const destino = `${LINK_ADMIN_LOJAS}/${id}?voltar=${encodeURIComponent(lista)}`;
    return <>{voltar}<Titulo>Ficha da loja</Titulo><Aviso tipo="erro">Não foi possível abrir a ficha.
      <a href={destino} className={`${link} justify-self-start`}>Tentar de novo</a>
    </Aviso></>;
  }
  const loja = (lojas.data as LojaAdmin[] | null)?.[0];
  const ficha = fichaR.data as Ficha | null;
  if (!loja || loja.id !== id.toLowerCase() || !ficha) notFound();
  const gestao = gestaoR.data as LojaGestao | null;
  const arquivada = loja.situacao === "arquivada";
  const excluida = loja.situacao === "excluida";
  const montagem = loja.status === "montagem";
  const preparar = montagem && !arquivada && !excluida;
  const lixeira = (lixeiraR.data as Lixeira | null)?.lojas;
  const naLixeira = lixeira?.find((l) => l.id === loja.id);
  const comConta = excluida && naLixeira?.origem === "conta";
  const regiaoNome = regiao.data?.find((r) => r.id === loja.microrregiao_id)?.nome;
  const local = [loja.tipo === "loja" ? "Loja" : "Vendedor individual", loja.cidade, regiaoNome !== loja.cidade && regiaoNome].filter(Boolean).join(" · ");
  const vencimento = loja.situacao === "teste" || loja.situacao === "teste_vencido" ? loja.teste_expira_em : loja.plano_expira_em;
  const suspensa = loja.status === "suspensa";
  const acesso = admin && !planos.error
    ? `Plano, cortesia e ${suspensa ? "reativação" : "suspensão"}`
    : suspensa ? "Reativar loja" : "Suspender loja";
  const atalho = classesBotao("secundario", false, "flex-1 px-2 text-sm", "toque");
  const cortesia = cortesiaR.cortesia;

  return (
    <div className="@container/ficha [overflow-wrap:anywhere]">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
        {voltar}
        <Badge variant={arquivada ? "secondary" : excluida || loja.status === "suspensa" ? "destructive" : "default"}>{SITUACAO[loja.situacao]}</Badge>
      </div>
      <div className="grid items-start gap-2 @4xl/ficha:grid-cols-5 @4xl/ficha:gap-5">
        <div className="min-w-0 space-y-2 @4xl/ficha:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-x-2">
            <Titulo sub={local}>{loja.nome}</Titulo>
            {loja.status === "ativa" && <Botao variante="texto" tamanho="toque" className="px-1 text-sm" href={linkLoja(encodeURIComponent(loja.slug))}>Ver vitrine</Botao>}
          </div>
          <Cartao>
            <dl className="grid gap-2 text-sm tabular-nums min-[19rem]:grid-cols-2">
              <Dado rotulo="Responsável">{montagem ? "Equipe até o aceite" : loja.dono_nome ?? "Indisponível"}</Dado>
              {podeOperar && loja.whatsapp && <Dado rotulo="WhatsApp">{telefone(loja.whatsapp)}</Dado>}
              <Dado rotulo="Plano">{montagem ? "Teste após o aceite" : loja.plano_efetivo_nome ?? loja.plano_nome ?? "Sem plano"}</Dado>
              {vencimento && <Dado rotulo="Vencimento">{quando(vencimento)}</Dado>}
              {loja.tipo === "loja" && <Dado rotulo="Verificação">{VERIFICACAO[ficha.verificacao] ?? "Indisponível"}</Dado>}
              {podeOperar && loja.tipo === "loja" && ficha.gerentes !== null && (
                <Dado rotulo="Equipe">{inteiro(ficha.gerentes)} {ficha.gerentes === 1 ? "gerente" : "gerentes"} · {inteiro(ficha.convites)} {ficha.convites === 1 ? "convite" : "convites"}</Dado>
              )}
              <Dado rotulo={`Anúncios (${inteiro(ficha.anuncios)} no total)`}>
                {inteiro(loja.anuncios_ativos)}{loja.limite_anuncios !== null && !montagem ? ` de ${inteiro(loja.limite_anuncios)}` : ""} no ar
              </Dado>
              {admin && ficha.pagamentos !== null && (
                <Dado rotulo={`Pagamentos (${inteiro(ficha.pagamentos)} no total)`}>{inteiro(ficha.cobrancas_pendentes)} em aberto</Dado>
              )}
            </dl>
          </Cartao>
          {admin && (
            <nav aria-label="Atalhos da loja" className="flex flex-col gap-2 min-[19rem]:flex-row">
              {!montagem && <a href={`/admin/usuarios/${loja.dono_id}`} className={atalho}>Titular</a>}
              <a href={`${LINK_ADMIN_ANUNCIOS}?loja=${loja.id}`} className={atalho}>Anúncios</a>
              <a href={`${LINK_ADMIN_PAGAMENTOS}?loja=${loja.id}&ambiente=todos`} className={atalho}>Pagamentos</a>
            </nav>
          )}
          {excluida && naLixeira && <Aviso tipo="erro">Na lixeira até {quando(naLixeira.apagar_apos)}.
            <a href="/admin/lixeira" className={`${link} justify-self-start`}>Abrir lixeira</a>
          </Aviso>}
        </div>
        <div className="min-w-0 space-y-2 @4xl/ficha:col-span-3">
          {preparar && (
            <Cartao>
              <h2 className="text-sm font-semibold text-beringela">Preparar a loja</h2>
              <p className="mt-1 mb-2 text-sm text-texto-suave">
                Só a equipe vê a loja. Quando o dono aceitar o convite, os produtos vão ao ar e o teste grátis começa.
              </p>
              {superAdmin ? (
                <div className="flex flex-wrap gap-2">
                  <form action={escolherLoja}>
                    <input type="hidden" name="loja" value={loja.id} />
                    <input type="hidden" name="voltar" value="/minha-conta/loja" />
                    <Botao type="submit" variante="secundario" className="max-w-full px-2 text-sm">Cuidar da loja</Botao>
                  </form>
                  <form action={escolherLoja}>
                    <input type="hidden" name="loja" value={loja.id} />
                    <input type="hidden" name="voltar" value="/anunciar" />
                    <Botao type="submit" variante="secundario" className="max-w-full px-2 text-sm">Cadastrar produto</Botao>
                  </form>
                </div>
              ) : (
                <p className="text-sm">Só o administrador principal pode preparar a loja e convidar o dono.</p>
              )}
            </Cartao>
          )}
          {superAdmin && preparar && conviteR.error && (
            <Aviso tipo="erro">Não foi possível ver o convite pendente. Atualize a página.</Aviso>
          )}
          {superAdmin && preparar && (
            <Secao titulo={conviteR.data ? `Convite para o dono até ${quando(conviteR.data.expira_em)}` : "Convidar o dono"}>
              {conviteR.data && (
                <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
                  <p>WhatsApp com final {conviteR.data.final_telefone}. Um convite novo cancela o anterior.</p>
                  <FormCancelarConviteDono loja={loja.id} />
                </div>
              )}
              <FormConvidarDono loja={loja.id} nome={loja.nome} />
            </Secao>
          )}
          {admin && !arquivada && !excluida && (gestao && locais && !gestaoR.error ? (
            <Secao titulo="Editar cadastro da loja">
              <FormGestaoLoja loja={gestao} locais={locais} />
            </Secao>
          ) : <Aviso tipo="erro">Não foi possível carregar a edição da loja. Atualize a página.</Aviso>)}
          {podeOperar && !arquivada && !excluida && !montagem && (
            <>
              {planos.error && <Aviso tipo="erro">Não foi possível carregar os planos. Atualize a página.</Aviso>}
              <Secao titulo={acesso}>
                <FormAcaoLoja key={loja.status} loja={loja} planos={planos.data ?? []}
                  permitidas={admin && !planos.error ? null : ["suspender", "reativar"]} />
              </Secao>
            </>
          )}
          {admin && !arquivada && !excluida && !montagem && (
            <>
              {cortesiaR.erro && <Aviso tipo="erro">Não foi possível ver a cortesia do Radar. Atualize a página.</Aviso>}
              <Secao titulo={cortesia ? `Cortesia do Radar até ${quando(cortesia.ate)}` : "Cortesia do Radar"}>
                {!cortesia && !cortesiaR.erro && <p className="mb-2 text-sm font-semibold">Sem cortesia ativa.</p>}
                {cortesia?.motivo && <p className="mb-2 text-sm font-semibold">{cortesia.motivo}</p>}
                <p className="mb-2 text-sm text-texto-suave">
                  Libera os pedidos exclusivos para lojas, o envio de ofertas e os avisos na hora até a data escolhida, mesmo sem selo ou plano pago.
                </p>
                <FormCortesiaRadar vitrineId={loja.id} ativa={!!cortesia} />
              </Secao>
            </>
          )}
          {admin && (
            <Secao titulo="Histórico da loja">
              <h3 className="text-sm text-beringela">Alterações no cadastro</h3>
              <div className="[&>section]:m-0 [&>section]:border-0 [&>section]:p-0 [&>section>h2]:hidden">
                <HistoricoGestao db={supabase} tipo="loja" id={id} />
              </div>
              {ficha.historico && (
                <div className="mt-2">
                  <h3 className="text-sm text-beringela">Ações administrativas</h3>
                  {ficha.historico.length === 30 && <p className="mt-1 text-legenda text-texto-suave">Últimas 30 ações</p>}
                  {ficha.historico.length ? (
                    <ol className="divide-y divide-borda">
                      {ficha.historico.map((item) => (
                        <li key={item.id} className="py-2 text-sm">
                          <p className="font-semibold">{ACOES[item.acao] ?? item.acao}</p>
                          <p>{item.motivo}</p>
                          <p className="text-legenda text-texto-suave">{quando(item.criado_em)}{item.operador && ` · ${item.operador}`}</p>
                        </li>
                      ))}
                    </ol>
                  ) : <p className="mt-1 text-sm text-texto-suave">Nenhuma ação registrada.</p>}
                </div>
              )}
            </Secao>
          )}
          {admin && loja.tipo === "loja" && !excluida && (
            <Secao titulo={arquivada ? "Restaurar do arquivo" : "Arquivar loja"}>
              <p className="mb-2 text-sm text-texto-suave">
                {arquivada ? "A loja voltará como suspensa." : "Use para lojas encerradas, duplicadas ou de teste."}
              </p>
              <FormArquivoLoja id={loja.id} nome={loja.nome} arquivada={arquivada} atualizado={ficha.atualizado_em}
                ativos={loja.anuncios_ativos} gerentes={ficha.gerentes ?? 0} convites={ficha.convites ?? 0}
                pendentes={ficha.cobrancas_pendentes} destaques={ficha.destaques_pagos} congelados={ficha.congelados} />
            </Secao>
          )}
          {admin && !arquivada && (lixeiraR.error || !lixeira ? (
            <Aviso tipo="erro">Não foi possível consultar a lixeira. Atualize a página.</Aviso>
          ) : (
            <Secao titulo={excluida ? "Restaurar da lixeira" : "Mover loja para a lixeira"} perigo={!excluida}>
              <div className="[&>section]:m-0 [&>section]:border-0 [&>section]:p-0 [&>section>h2]:hidden">
                <FormLixeiraLoja id={loja.id} naLixeira={excluida} comConta={comConta} />
              </div>
            </Secao>
          ))}
        </div>
      </div>
    </div>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return <div><dt className="text-legenda text-texto-suave">{rotulo}</dt><dd className="font-semibold">{children}</dd></div>;
}
