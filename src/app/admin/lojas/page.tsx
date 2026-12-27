import { ChevronDown, ChevronRight, SlidersHorizontal } from "lucide-react";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { NativeSelect } from "@/components/ui/native-select";
import { API_VERIFICACAO_VENDEDOR } from "@/lib/verificacao-vendedor";
import { linkInstagram, linkSiteLoja } from "@/components/vitrine/regras";
import Link from "next/link";
import { redirect } from "next/navigation";
import { exigirTela } from "@/lib/admin/equipe";
import { eSuperAdmin } from "@/lib/admin/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { createClient } from "@/lib/supabase/server";
import { quantosFaltam } from "@/lib/admin/quantos-faltam";
import { inteiro, quando } from "@/lib/admin/formato";
import { ehUuid, linkLoja, telefone } from "@/lib/formato";
import { LINK_ADMIN_LOJAS } from "@/lib/rotas";
import { Aviso, Cartao, Titulo, estiloBotaoSec } from "@/components/admin/ui";
import { FilaLojas, AvisosLojas, type AvisoVerificacaoLoja, type PedidoVerificacaoLoja } from "./fila-lojas";
import { FormAcaoLoja, FormRevisaoLoja, FormVerificacao, FormRevogarVendedorPf, FormDecidirVerificacaoPf } from "./formularios";
import type { AcaoLoja, LojaAdmin } from "@/lib/tipos-cobranca";
import { Badge, type TomSelo } from "@/components/ui/badge";

export const metadata = { title: "Lojas" };

// Tela 5 · Lojistas e vitrines: plano, vencimento, anúncios no ar, propostas do Radar no mês e situação.
// Ações operacionais e revisão dos dados comerciais, gravadas no histórico.
// Verificações pendentes (documento, selfie, CNPJ) com aprovar/recusar.

const POR_PAGINA = 30;

const SITUACOES: { valor: LojaAdmin["situacao"]; nome: string; cor: TomSelo }[] = [
  { valor: "teste", nome: "Em teste", cor: "default" },
  { valor: "teste_vencido", nome: "Teste vencido", cor: "warning" },
  { valor: "ativa", nome: "Plano em dia", cor: "success" },
  { valor: "vencida", nome: "Plano vencido", cor: "warning" },
  { valor: "gratis", nome: "Grátis", cor: "secondary" },
  { valor: "inadimplente", nome: "Inadimplente", cor: "destructive" },
  { valor: "arquivada", nome: "Arquivada", cor: "secondary" },
  { valor: "suspensa", nome: "Suspensa", cor: "destructive" },
  { valor: "excluida", nome: "Na lixeira", cor: "destructive" },
  { valor: "montagem", nome: "Em montagem", cor: "secondary" },
];
const SITUACAO = new Map(SITUACOES.map((s) => [s.valor, s]));

type Params = Promise<Record<string, string | string[] | undefined>>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

type Verificacao = {
  id: string;
  tipo: string;
  criado_em: string;
  perfil_id: string;
  // Só se há arquivo. O caminho do arquivo não sai para a sessão: vai pela chave de serviço, depois do registro de acesso.
  arquivo_presente: boolean;
  perfis: { nome: string | null } | null;
};

const ESTADO_REVISAO: Record<string, { rotulo: string; cor: TomSelo }> = {
  pendente: { rotulo: "Verificação pendente", cor: "warning" },
  aprovada: { rotulo: "Loja verificada", cor: "success" },
  correcao: { rotulo: "Correção solicitada", cor: "warning" },
  recusada: { rotulo: "Verificação recusada", cor: "destructive" },
};

const MOTIVOS_REVISAO = [
  { valor: "dados_inconsistentes", rotulo: "Dados comerciais inconsistentes" },
  { valor: "link_invalido", rotulo: "Link inválido ou incompatível com a loja" },
  { valor: "contato_nao_confirmado", rotulo: "Controle do WhatsApp não confirmado" },
  { valor: "titularidade", rotulo: "Titularidade não comprovada" },
  { valor: "outro", rotulo: "Outro motivo" },
];

type RevisaoLoja = {
  id: string;
  estado: keyof typeof ESTADO_REVISAO;
  revisao: number | null;
  motivo: string | null;
  cnpj: string | null;
  instagram: string | null;
  whatsapp_comercial: string | null;
  whatsapp_conta: string | null;
  responsavel: string | null;
  nome: string | null;
  slug: string | null;
  cidade: string | null;
  bairro: string | null;
  endereco: string | null;
  site_url: string | null;
  telefone_publico: string | null;
  /** Loja sem CNPJ guardado (ou com documento esperando): o selo só sai pela fila. */
  so_pela_fila?: boolean | null;
  /** Documento de pessoa física esperando. Vem por loja, porque a fila mostra só os 50 pedidos mais antigos. */
  documento_na_fila?: boolean | null;
};

const BUCKET_VERIFICACOES = "verificacoes";
const LINK_ARQUIVO_SEGUNDOS = 120; // o link do arquivo vale só 2 minutos
const PRECISA_ARQUIVO = new Set(["documento", "selfie"]);

/**
 * Links temporários dos arquivos (bucket privado). Sem chave ou sem bucket: sem link (não quebra a tela).
 * Cada link é um acesso: grava antes de assinar, pela sessão de quem abre. Se não gravar, não há link.
 */
async function linksDosArquivos(verificacoes: Verificacao[], supabase: Awaited<ReturnType<typeof createClient>>): Promise<Map<string, string>> {
  const links = new Map<string, string>();
  const comArquivo = verificacoes.filter((v) => v.arquivo_presente);
  if (comArquivo.length === 0) return links;
  const gravados = await Promise.all(
    comArquivo.map(async (v) => ({ v, ok: !(await supabase.rpc("registrar_acesso_documento", { p_acao: "link_arquivo", p_pedido: v.id })).error })),
  );
  const liberados = gravados.filter((g) => g.ok).map((g) => g.v);
  if (liberados.length === 0) return links;
  try {
    const admin = supabaseAdmin();
    // Caminho só depois do registro de acesso (acima), pela chave de serviço, e só dos pedidos liberados.
    const { data: caminhos } = await admin.from("perfis_verificacoes").select("id, arquivo_path").in("id", liberados.map((v) => v.id));
    const caminhoDe = new Map((caminhos ?? []).map((c) => [c.id as string, c.arquivo_path as string | null]));
    const comCaminho = liberados.filter((v) => caminhoDe.get(v.id));
    if (comCaminho.length === 0) return links;
    const { data } = await admin.storage.from(BUCKET_VERIFICACOES).createSignedUrls(
      comCaminho.map((v) => caminhoDe.get(v.id)!),
      LINK_ARQUIVO_SEGUNDOS,
    );
    for (const item of data ?? []) {
      const v = comCaminho.find((x) => caminhoDe.get(x.id) === item.path);
      if (v && item.signedUrl && !item.error) links.set(v.id, item.signedUrl);
    }
  } catch {
    /* sem link: a tela mostra que não dá para conferir */
  }
  return links;
}

export default async function LojasPage({ searchParams }: { searchParams: Params }) {
  // Administrador: tudo. Suporte: todas as regiões, só suspender/reativar e verificações.
  // Franqueado: só a região dele (o banco troca o filtro pela região dele) e só leitura.
  const { supabase, papel } = await exigirTela("lojas");
  const franqueado = papel === "franqueado";
  const acoesDoPapel: AcaoLoja[] | null = papel === "administrador" ? null : papel === "suporte" ? ["suspender", "reativar"] : [];
  const sp = await searchParams;
  const busca = um(sp.q).trim().slice(0, 80);
  const situacao = SITUACAO.has(um(sp.situacao) as LojaAdmin["situacao"]) ? um(sp.situacao) : "";
  const regiao = !franqueado && ehUuid(um(sp.regiao)) ? um(sp.regiao) : "";
  const tipo = um(sp.tipo) === "pf" || um(sp.tipo) === "loja" ? um(sp.tipo) : "";
  const pagina = Math.max(1, Math.min(1000, Number.parseInt(um(sp.pagina), 10) || 1));
  const [lojasR, regioesR, planosR, verifR, superAdmin, filaPf, filaLojas, avisosLojas] = await Promise.all([
    supabase.rpc("admin_lojas", {
      p_busca: busca || null,
      p_situacao: situacao || null,
      p_regiao: regiao || null,
      p_tipo: tipo || null,
      p_limite: POR_PAGINA,
      p_deslocamento: (pagina - 1) * POR_PAGINA,
    }),
    supabase.from("microrregioes").select("id, nome").order("nome"),
    papel === "administrador"
      ? supabase.from("planos").select("codigo, nome, ordem").neq("codigo", "promocional").order("ordem")
      : Promise.resolve({ data: [], error: null }),
    franqueado
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("perfis_verificacoes")
          .select("id, tipo, criado_em, perfil_id, arquivo_presente, perfis!perfis_verificacoes_perfil_id_fkey(nome)", { count: "exact" })
          .eq("status", "pendente")
          .order("criado_em")
          .limit(50),
    papel === "administrador" ? eSuperAdmin(supabase) : Promise.resolve(false),
    franqueado ? Promise.resolve({ data: [], error: null }) : supabase.rpc("admin_fila_verificacao_pf"),
    franqueado ? Promise.resolve({ data: [], error: null }) : supabase.rpc("admin_fila_verificacao_loja"),
    franqueado ? Promise.resolve({ data: [], error: null }) : supabase.rpc("admin_avisos_verificacao_loja"),
  ]);

  const lojas = ((lojasR.data ?? []) as LojaAdmin[]).map((l) => ({ ...l, total: Number(l.total) }));
  const total = lojas[0]?.total ?? 0;
  // Página depois do fim (endereço velho ou filtro novo numa página alta): volta para a primeira.
  // O total vem das linhas da página, então numa página vazia ele não existe.
  const paginaVazia = !lojasR.error && lojas.length === 0 && pagina > 1;
  const regioes = (regioesR.data ?? []) as { id: string; nome: string }[];
  const nomeRegiao = new Map(regioes.map((r) => [r.id, r.nome]));
  const planos = (planosR.data ?? []) as { codigo: string; nome: string }[];
  const verificacoes = (verifR.data ?? []) as unknown as Verificacao[];
  const filtrando = !!(busca || situacao || regiao || tipo);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const linkPagina = (n: number) => {
    const q = new URLSearchParams();
    if (busca) q.set("q", busca);
    if (situacao) q.set("situacao", situacao);
    if (regiao) q.set("regiao", regiao);
    if (tipo) q.set("tipo", tipo);
    if (n > 1) q.set("pagina", String(n));
    const s = q.toString();
    return s ? `${LINK_ADMIN_LOJAS}?${s}` : LINK_ADMIN_LOJAS;
  };
  if (paginaVazia) redirect(linkPagina(1));
  const idsLojas = lojas.filter((loja) => loja.tipo === "loja").map((loja) => loja.id);
  const [links, revisoesR, contagemR, podeDocumentosR] = await Promise.all([
    linksDosArquivos(verificacoes, supabase),
    idsLojas.length
      ? supabase.rpc("admin_verificacoes_lojas", { p_ids: idsLojas })
      : Promise.resolve({ data: [], error: null }),
    // Contagem real das filas (sem o limite de 50 de cada função). Se falhar, a tela usa o tamanho da lista.
    franqueado ? Promise.resolve({ data: null, error: null }) : supabase.rpc("admin_contagem_verificacoes"),
    franqueado ? Promise.resolve({ data: null, error: null }) : supabase.rpc("pode_ver_documentos"),
  ]);
  const revisoes = new Map(((revisoesR.data ?? []) as RevisaoLoja[]).map((revisao) => [revisao.id, revisao]));
  const contagemDados = contagemR.data as { pessoa_fisica?: unknown; loja?: unknown } | null;
  const contagem = !contagemR.error && typeof contagemDados?.pessoa_fisica === "number" && typeof contagemDados?.loja === "number"
    ? { pessoa_fisica: contagemDados.pessoa_fisica, loja: contagemDados.loja }
    : null;
  const verDocumentos = podeDocumentosR.data === true;
  const pfTotal = contagem ? Number(contagem.pessoa_fisica) : (filaPf.data?.length ?? 0);
  const lojaTotal = contagem ? Number(contagem.loja) : (filaLojas.data?.length ?? 0);
  const antigasTotal = (verifR as { count?: number | null }).count ?? verificacoes.length;

  const temFilaPf = filaPf.error || filaPf.data?.length;
  const temFilaLoja = filaLojas.error || filaLojas.data?.length;
  const temAvisos = avisosLojas.error || avisosLojas.data?.length;
  const semPendencias = !temFilaPf && !temFilaLoja && !temAvisos && !verifR.error && !verificacoes.length;
  const pedidosLoja = (filaLojas.data ?? []) as PedidoVerificacaoLoja[];
  const atrasadas = pedidosLoja.filter(p => p.atrasada).length;
  const pendencias = lojaTotal + pfTotal + (avisosLojas.data?.length ?? 0);
  const erroNaFila = !!(filaPf.error || filaLojas.error || avisosLojas.error || verifR.error);
  const filtros = [
    SITUACAO.get(situacao as LojaAdmin["situacao"])?.nome,
    tipo === "pf" ? "Pessoa física" : tipo === "loja" ? "Loja" : null,
    regiao && (nomeRegiao.get(regiao) ?? "Região selecionada"),
  ].filter(Boolean);
  const voltar = filtrando || pagina > 1 ? "?" + new URLSearchParams({ voltar: linkPagina(pagina) }) : "";

  return (
    <div className="space-y-2 [overflow-wrap:anywhere] [&_form_button]:max-w-full">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Titulo>Lojas</Titulo>
        {papel === "administrador" && (
          <div className="flex flex-wrap items-center gap-2">
            {superAdmin && (
              <a href={`/admin/lojas/montar${voltar}`} className={classesBotao("texto", false, "max-w-full px-1 text-sm", "toque")}>
                Montar loja<span className="sr-only"> para um dono</span>
              </a>
            )}
            <a href={`/admin/lojas/nova${voltar}`} className={classesBotao("primario", false, "max-w-full px-3", "acao")}>Cadastrar loja</a>
          </div>
        )}
        {franqueado && <p className="text-sm text-texto-suave">Sua região · Somente consulta</p>}
      </div>
      {sp.excluida === "1" && <Aviso tipo="ok">Loja excluída. A conta do titular foi mantida.</Aviso>}
      <CampoBusca
        id="buscar-vendedores" valor={busca} caminho={LINK_ADMIN_LOJAS} maxLength={80}
        rotulo={franqueado ? "Buscar loja ou responsável" : "Buscar loja, responsável, WhatsApp ou CNPJ"}
        placeholder="Buscar vendedor"
      >
        <details className="group min-w-0 open:w-full">
          <summary className="flex min-h-toque cursor-pointer list-none items-center gap-1 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden">
            <SlidersHorizontal aria-hidden className="size-4 shrink-0" />
            Filtros{filtros.length > 0 && ` (${filtros.length})`}
            <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
          </summary>
          <p className="mb-2 text-legenda text-texto-suave">
            {franqueado ? "Busque por loja ou responsável." : "Busque por nome, responsável, WhatsApp ou CNPJ."}
          </p>
          <div className="grid items-end gap-2 md:grid-cols-4 @3xs/area:max-md:grid-cols-2">
            <label className="min-w-0 text-sm font-semibold">
              Situação
              <NativeSelect name="situacao" defaultValue={situacao} className="mt-1">
                <option value="">Todas</option>
                {SITUACOES.map((s) => <option key={s.valor} value={s.valor}>{s.nome}</option>)}
              </NativeSelect>
            </label>
            <label className="min-w-0 text-sm font-semibold">
              Tipo
              <NativeSelect name="tipo" defaultValue={tipo} className="mt-1">
                <option value="">Todos</option>
                <option value="loja">Loja</option>
                <option value="pf">Pessoa física</option>
              </NativeSelect>
            </label>
            {!franqueado && (
              <label className="min-w-0 text-sm font-semibold">
                Região
                <NativeSelect name="regiao" defaultValue={regiao} className="mt-1">
                  <option value="">Todas</option>
                  {regioes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
                  {regiao && !nomeRegiao.has(regiao) && <option value={regiao}>Região selecionada</option>}
                </NativeSelect>
              </label>
            )}
            <Botao type="submit" variante="secundario" tamanho="toque" className="px-2">Aplicar filtros</Botao>
          </div>
        </details>
      </CampoBusca>
      {regioesR.error && !franqueado && <Aviso tipo="erro">Não foi possível carregar as regiões. Atualize a página.</Aviso>}

      {!franqueado && (pendencias > 0 || erroNaFila) && (
        <details className="group/fila space-y-2" open={erroNaFila}>
          <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden">
            <span className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
              Verificações e avisos{!erroNaFila && ` (${pendencias})`}
              {atrasadas > 0 && <Badge variant="destructive">{atrasadas} {atrasadas === 1 ? "atrasada" : "atrasadas"}</Badge>}
              {erroNaFila && <Badge variant="warning">Falha na consulta</Badge>}
            </span>
            <ChevronDown aria-hidden className="size-4 shrink-0 group-open/fila:rotate-180" />
          </summary>
          <a href="#lista-lojas" className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Ir para vendedores</a>
          {temFilaPf ? (
            <section aria-labelledby="fila-pf" className="space-y-2">
              <h2 id="fila-pf" className="text-sm font-semibold text-beringela">Documentos de vendedores individuais</h2>
              {filaPf.error ? <Aviso tipo="erro">Não foi possível carregar a fila de documentos. Atualize a página.</Aviso>
                : <ul className="grid items-start gap-2 md:grid-cols-2">
                  {(filaPf.data as { id: string; nome: string; cidade: string | null; criado_em: string; dados_atuais: boolean }[]).map((envio) => (
                    <li key={envio.id} className="min-w-0">
                      <Cartao className="py-2">
                        <details className="group">
                          <summary className="grid min-h-toque cursor-pointer list-none grid-cols-1 items-center gap-2 @3xs/painel:grid-cols-[minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
                            <span>
                              <span className="font-semibold text-beringela">{envio.nome}</span>
                              <span className="block text-legenda text-texto-suave">{envio.cidade ? `${envio.cidade} · ` : ""}Enviado {quando(envio.criado_em)}</span>
                              {!envio.dados_atuais && <span className="text-sm text-aviso">Dados alterados. Peça novo envio.</span>}
                            </span>
                            <span className="flex items-center gap-1 text-sm font-semibold whitespace-nowrap text-laranja-escuro">Conferir<ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" /></span>
                          </summary>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <a href={`${API_VERIFICACAO_VENDEDOR}/${envio.id}/documento`} download className={classesBotao("secundario", false, "max-w-full px-2 text-sm", "toque")}>Baixar documento</a>
                            <a href={`${API_VERIFICACAO_VENDEDOR}/${envio.id}/comprovante`} download className={classesBotao("secundario", false, "max-w-full px-2 text-sm", "toque")}>Baixar comprovante</a>
                          </div>
                          <FormDecidirVerificacaoPf id={envio.id} dadosAtuais={envio.dados_atuais} />
                        </details>
                      </Cartao>
                    </li>
                  ))}
                </ul>}
              {!filaPf.error && quantosFaltam(pfTotal, filaPf.data?.length ?? 0) > 0 && (
                <p className="text-sm font-semibold text-texto-suave">e mais {quantosFaltam(pfTotal, filaPf.data?.length ?? 0)}</p>
              )}
            </section>
          ) : null}
          {temFilaLoja ? <FilaLojas pedidos={pedidosLoja} erro={!!filaLojas.error} faltam={quantosFaltam(lojaTotal, pedidosLoja.length)} verDocumentos={verDocumentos} /> : null}
          {temAvisos ? <AvisosLojas avisos={(avisosLojas.data ?? []) as AvisoVerificacaoLoja[]} erro={!!avisosLojas.error} /> : null}
          {verifR.error && <Aviso tipo="erro">Não foi possível carregar as demais verificações. Atualize a página.</Aviso>}
        </details>
      )}

      {verificacoes.length > 0 && (
        <section aria-labelledby="verificacoes" className="space-y-2">
          <h2 id="verificacoes" className="text-sm font-semibold text-beringela">
            Verificações pendentes ({antigasTotal})
          </h2>
          <ul className="grid gap-3 md:grid-cols-2">
            {verificacoes.map((v) => (
              <li key={v.id}>
                <Cartao>
                  <p className="text-base font-semibold text-beringela">{v.perfis?.nome ?? "Pessoa"}</p>
                  <p className="mb-3 text-sm text-texto-suave">
                    {v.tipo === "documento" ? "Documento" : v.tipo === "selfie" ? "Selfie" : v.tipo === "cnpj" ? "CNPJ" : v.tipo} · enviado {quando(v.criado_em)}
                  </p>
                  {links.has(v.id) ? (
                    <a
                      href={links.get(v.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mb-3 inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4"
                    >
                      Ver o arquivo enviado (o link vale 2 minutos)
                    </a>
                  ) : PRECISA_ARQUIVO.has(v.tipo) ? (
                    <p className="mb-3 text-sm font-semibold text-aviso">
                      {!verDocumentos
                        ? "Só quem pode ver documentos abre este arquivo."
                        : v.arquivo_presente
                          ? "Não deu para abrir o arquivo agora. Atualize a página."
                          : "Sem arquivo para conferir."}{" "}
                      Só dá para recusar.
                    </p>
                  ) : null}
                  <FormVerificacao id={v.id} podeAprovar={!PRECISA_ARQUIVO.has(v.tipo) || links.has(v.id)} />
                </Cartao>
              </li>
            ))}
          </ul>
          {quantosFaltam(antigasTotal, verificacoes.length) > 0 && (
            <p className="text-sm font-semibold text-texto-suave">e mais {quantosFaltam(antigasTotal, verificacoes.length)}</p>
          )}
        </section>
      )}

      <section aria-labelledby="lista-lojas" id={temFilaLoja ? undefined : "fila-lojas"}>
        {filtros.length > 0 && <p className="text-sm text-texto-suave">{filtros.join(" · ")}</p>}
        <div id={temFilaPf ? undefined : "fila-pf"} className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
          <h2 id="lista-lojas" className="text-lg font-semibold text-beringela">
            {lojasR.error ? "Vendedores" : `${inteiro(total)} ${total === 1 ? "vendedor" : "vendedores"}`}
          </h2>
          {!franqueado && semPendencias && !filtrando && <span className="text-legenda text-texto-suave">
            <span className="sr-only">Nenhuma verificação ou aviso pendente.</span><span aria-hidden>Fila vazia</span>
          </span>}
          {filtrando && <a href={LINK_ADMIN_LOJAS} className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Limpar filtros</a>}
        </div>
        {revisoesR.error && <Aviso tipo="erro">Não deu para carregar a verificação das lojas. Atualize a página.</Aviso>}
        {planosR.error && <Aviso tipo="erro">Não foi possível carregar os planos. Atualize a página antes de trocar um plano.</Aviso>}
        {lojasR.error ? (
          <Aviso tipo="erro">
            Não deu para ler as lojas agora.
            <a href={linkPagina(pagina)} className={classesBotao("texto", false, "justify-self-start px-1", "toque")}>Tentar novamente</a>
          </Aviso>
        ) : lojas.length === 0 ? (
          <Vazio titulo={filtrando ? "Nenhum vendedor com estes filtros" : "Nenhum vendedor cadastrado"}>
            <a href={filtrando ? "#buscar-vendedores" : LINK_ADMIN_LOJAS} className={estiloBotaoSec}>
              {filtrando ? "Editar busca" : "Atualizar lista"}
            </a>
          </Vazio>
        ) : (
          <ul className="divide-y divide-borda rounded-card border border-borda bg-cartao">
            {lojas.map((l) => {
              const sit = SITUACAO.get(l.situacao);
              const revisao = revisoes.get(l.id);
              const estadoRevisao = revisao && ESTADO_REVISAO[revisao.estado];
              const vence = l.situacao === "teste" || l.situacao === "teste_vencido" ? l.teste_expira_em : l.plano_expira_em;
              const podeRevisar = !franqueado && l.tipo === "loja" && !revisoesR.error && revisao && estadoRevisao;
              const podeAgir = l.tipo === "pf" && (acoesDoPapel === null || acoesDoPapel.length > 0);
              return (
                <li key={l.id} className="grid min-w-0 grid-cols-1 items-center gap-x-2 px-3 py-1 @max-3xs/area:gap-y-2 @3xs/area:grid-cols-[minmax(0,1fr)_auto]">
                  <details className="group contents [&::details-content]:col-span-full [&::details-content]:row-start-3 @3xs/area:[&::details-content]:row-start-2">
                    <summary className="grid min-h-toque cursor-pointer list-none items-center gap-x-3 gap-y-1 rounded-campo py-1 hover:bg-fundo md:grid-cols-[minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
                      <span>
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold text-beringela">{l.nome}</span>
                          {sit && <Badge variant={sit.cor}>{sit.nome}</Badge>}
                        </span>
                        <span className="block text-legenda text-texto-suave tabular-nums">
                          {[l.tipo === "loja" ? "Loja" : "Pessoa física", l.cidade || nomeRegiao.get(l.microrregiao_id),
                            `${inteiro(l.anuncios_ativos)} ${l.anuncios_ativos === 1 ? "anúncio" : "anúncios"} no ar`].filter(Boolean).join(" · ")}
                        </span>
                        {l.plano_proximo && <span className="block text-sm text-texto-suave">
                          Troca já paga para {l.plano_proximo_nome ?? l.plano_proximo} até {quando(l.plano_proximo_ate)}.
                        </span>}
                        {l.tipo === "loja" && !revisoesR.error && !estadoRevisao && (
                          <span className="block text-sm font-semibold text-aviso">Verificação indisponível. Atualize a página.</span>
                        )}
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {estadoRevisao && <Badge variant={estadoRevisao.cor}>{estadoRevisao.rotulo}</Badge>}
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-beringela">
                          Detalhes<span className="sr-only">{podeRevisar ? " do plano e revisão da loja" : podeAgir ? " do plano e ações" : " do plano e uso"}</span>
                          <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
                        </span>
                      </span>
                    </summary>
                    <div className="col-span-full space-y-2 border-t border-borda py-2">
                      {(l.dono_nome || (!franqueado && l.whatsapp)) && <p className="text-sm">
                        {l.dono_nome && <>Responsável · {l.dono_nome}</>}
                        {!franqueado && l.whatsapp && <span className="block tabular-nums">WhatsApp · {telefone(l.whatsapp)}</span>}
                      </p>}
                      <dl className="grid gap-2 text-sm @3xs/area:grid-cols-2">
                        <div>
                          <dt className="text-texto-suave">Plano</dt>
                          <dd className="font-semibold">
                            {l.plano_nome ?? l.plano ?? "Não informado"}
                            {l.plano_efetivo_nome && l.plano_efetivo_nome !== l.plano_nome && (
                              <span className="block text-legenda font-normal text-texto-suave">Em uso agora · {l.plano_efetivo_nome}</span>
                            )}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-texto-suave">Vence</dt>
                          <dd className="font-semibold tabular-nums">{vence ? quando(vence) : "Não vence"}</dd>
                        </div>
                        <div>
                          <dt className="text-texto-suave">Anúncios no ar</dt>
                          <dd className="font-semibold tabular-nums">
                            {inteiro(l.anuncios_ativos)}
                            {l.limite_anuncios !== null ? ` de ${inteiro(l.limite_anuncios)}` : ""}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-texto-suave">Propostas do Radar no mês</dt>
                          <dd className="font-semibold tabular-nums">
                            {inteiro(l.propostas_mes)}
                            {l.propostas_limite !== null ? ` de ${inteiro(l.propostas_limite)}` : ""}
                          </dd>
                        </div>
                      </dl>
                      {(podeRevisar || podeAgir) && <p className="text-legenda text-texto-suave">As alterações ficam no histórico.</p>}
                      {podeRevisar && (revisao.documento_na_fila ? (
                        <p className="border-t border-borda pt-2 text-sm">
                          Loja de pessoa física com documento esperando conferência.{" "}
                          <a href="#fila-lojas" className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4">Conferir na fila</a>
                        </p>
                      ) : <PainelRevisaoLoja revisao={revisao} />)}
                      {l.tipo === "pf" && !franqueado && l.dono_nome && (
                        <details className="border-t border-borda">
                          <summary className="min-h-toque cursor-pointer py-3 font-semibold text-laranja-escuro">Verificação do vendedor individual</summary>
                          <FormRevogarVendedorPf vitrine={l.id} nome={l.dono_nome} />
                        </details>
                      )}
                      {podeAgir && <FormAcaoLoja loja={l} planos={planos} permitidas={acoesDoPapel} />}
                    </div>
                  </details>
                  <a href={`${LINK_ADMIN_LOJAS}/${l.id}${voltar}`}
                    className={classesBotao("texto", false, "gap-1 px-0 text-sm", "toque")} aria-label={`Abrir ficha de ${l.nome}`}>
                    Ficha<ChevronRight aria-hidden className="size-4" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
        {paginas > 1 && (
          <nav aria-label="Páginas" className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {pagina > 1 ? (
              <a href={linkPagina(pagina - 1)} className={estiloBotaoSec}>
                Anterior
              </a>
            ) : (
              <span />
            )}
            <span className="text-sm text-texto-suave">
              Página {pagina} de {paginas}
            </span>
            {pagina < paginas ? (
              <a href={linkPagina(pagina + 1)} className={estiloBotaoSec}>
                Próxima
              </a>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </div>
  );
}

function PainelRevisaoLoja({ revisao }: { revisao: RevisaoLoja }) {
  const urlVitrine = revisao.slug && /^[a-z0-9-]{3,60}$/.test(revisao.slug) ? linkLoja(revisao.slug) : null;
  const site = linkSiteLoja(revisao.site_url);
  const urlInstagram = linkInstagram(revisao.instagram);
  const motivo = MOTIVOS_REVISAO.find((opcao) => opcao.valor === revisao.motivo);
  const estiloLink = "inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4";

  return (
    <section className="border-t border-borda pt-2">
      <h4 className="mb-2 text-sm font-semibold text-beringela">Revisar dados da loja</h4>
      <dl className="grid gap-2 text-sm @3xs/area:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-texto-suave">Nome comercial</dt>
          <dd className="font-semibold break-words">{revisao.nome || "Não informado"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-texto-suave">Endereço cadastrado</dt>
          <dd className="font-semibold break-words">
            {[revisao.endereco, revisao.bairro, revisao.cidade].filter(Boolean).join(", ") || "Não informado"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-texto-suave">Responsável</dt>
          <dd className="font-semibold break-words">{revisao.responsavel || "Não informado"}</dd>
        </div>
        <div>
          <dt className="text-texto-suave">CNPJ cadastrado</dt>
          <dd className="font-semibold break-words">{revisao.cnpj || "Não informado"}</dd>
        </div>
        <div>
          <dt className="text-texto-suave">WhatsApp comercial</dt>
          <dd className="font-semibold">{revisao.whatsapp_comercial ? telefone(revisao.whatsapp_comercial) : "Não informado"}</dd>
        </div>
        <div>
          <dt className="text-texto-suave">WhatsApp confirmado da conta</dt>
          <dd className="font-semibold">{revisao.whatsapp_conta ? telefone(revisao.whatsapp_conta) : "Aguardando confirmação"}</dd>
        </div>
      </dl>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
        {urlVitrine && (
          <Link href={urlVitrine} target="_blank" rel="noopener noreferrer" className={estiloLink}>Abrir vitrine</Link>
        )}
        {site && <a href={site} target="_blank" rel="noopener noreferrer" className={estiloLink}>Conferir site da loja</a>}
        {revisao.telefone_publico && <span>Telefone comercial {telefone(revisao.telefone_publico)}</span>}
        {urlInstagram ? (
          <a href={urlInstagram} target="_blank" rel="noopener noreferrer" className={estiloLink}>Abrir Instagram (@{revisao.instagram})</a>
        ) : (
          <span className="text-texto-suave">{revisao.instagram ? `Instagram inválido (${revisao.instagram})` : "Instagram não informado"}</span>
        )}
      </div>
      {motivo && <p className="mt-1 text-sm text-texto-suave">Último motivo registrado. {motivo.rotulo}.</p>}
      {urlVitrine && revisao.revisao !== null && Number.isInteger(revisao.revisao) ? (
        <FormRevisaoLoja
          key={`${revisao.id}-${revisao.revisao}`}
          loja={revisao.id}
          revisao={revisao.revisao}
          motivos={MOTIVOS_REVISAO}
          whatsappConfirmado={Boolean(revisao.whatsapp_conta)}
          instagramValido={!revisao.instagram || Boolean(urlInstagram)}
          aprovada={revisao.estado === "aprovada"}
          soPelaFila={revisao.so_pela_fila === true}
        />
      ) : (
        <Aviso tipo="erro">A revisão está indisponível. Atualize a página.</Aviso>
      )}
    </section>
  );
}
