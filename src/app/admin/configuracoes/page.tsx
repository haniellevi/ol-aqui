import Link from "next/link";
import { LinkArea } from "@/components/admin/link-area";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { eSuperAdmin, exigirAdmin } from "@/lib/admin/auth";
import { CHAVES_DE_PLANO, CHAVES_SO_ADMIN_PRINCIPAL, emCentavos, NOMES_GRUPO, OPCOES_FIXAS, tipoDaChave, valorParaForm, type Opcao } from "@/lib/admin/config";
import { inteiro, quando, reais } from "@/lib/admin/formato";
import { MODELOS_FIXOS_IA } from "@/lib/ia-modelos";
import { TextoConfiguracao } from "@/components/admin/texto-configuracao";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { configGenericaEditavel, permiteExcecaoRegional } from "@/lib/admin/config-visibilidade";
import { Vazio } from "@/components/ui/vazio";
import { FormConfig, FormExcecao, RemoverExcecao } from "./form-config";

export const metadata = { title: "Configurações" };

type Config = {
  id: string;
  chave: string;
  microrregiao_id: string | null;
  valor: unknown;
  descricao: string | null;
  publico: boolean;
  atualizado_em: string;
};

const AREAS = [
  { nome: "Comercial e catálogo", links: [
    ["Planos", "/admin/planos"], ["Teste grátis e avulsos", "/admin/configuracoes?grupo=planos"],
    ["Destaques", "/admin/destaques"], ["Regiões e cidades", "/admin/regioes"],
    ["Categorias e campos", "/admin/categorias"], ["Categorias sugeridas", "/admin/categorias/sugeridas"],
  ] },
  { nome: "Conteúdo e automação", links: [
    ["Textos e início", "/admin/textos"], ["Mensagens", "/admin/mensagens"],
    ["Configurar Lia", "/admin/robo"], ["Modelos de IA", "/admin/configuracoes?grupo=ia"],
  ] },
  { nome: "Equipe e privacidade", links: [
    ["Equipe e permissões", "/admin/equipe"], ["Contatos de suporte", "/admin/configuracoes?grupo=geral"],
    ["Consultas e histórico", "/admin/compliance"],
  ] },
] as const;

function LinksDeAjustes({ nome, links, atual }: { nome: string; links: readonly (readonly [string, string])[]; atual?: string }) {
  return (
    <nav aria-label={nome} className="grid gap-2 rounded-card border border-borda bg-cartao px-1 lg:grid-cols-3 @3xs/area:max-lg:grid-cols-2">
      {links.map(([rotulo, href]) => (
        <LinkArea key={href} href={href} aria-current={atual === href ? "page" : undefined}
          className="flex min-h-toque min-w-0 items-center justify-between gap-1 rounded-campo px-1 py-1 text-sm font-semibold [overflow-wrap:anywhere] text-beringela hover:bg-selecao aria-[current=page]:bg-selecao md:px-3">
          {rotulo}<ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
        </LinkArea>
      ))}
    </nav>
  );
}

function Grupos({ atual }: { atual?: string }) {
  return (
    <details key={atual} className="group/grupos [&>nav]:mt-2">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-laranja-escuro [&::-webkit-details-marker]:hidden">
        {atual ? "Trocar grupo de ajustes" : "Ajustes avançados"}
        <ChevronDown className="size-4 shrink-0 group-open/grupos:rotate-180" aria-hidden />
      </summary>
      <LinksDeAjustes nome="Ajustes avançados" atual={atual && `/admin/configuracoes?grupo=${atual}`}
        links={Object.entries(NOMES_GRUPO).map(([g, nome]) => [nome, `/admin/configuracoes?grupo=${g}`])} />
    </details>
  );
}

const TITULOS: Record<string, string> = {
  "assinatura.aviso_vencimento_dias": "Aviso antes do vencimento",
  "assinatura.periodos": "Períodos e descontos",
  "avulso.dias": "Duração do anúncio avulso",
  "avulso.preco_centavos": "Preço do anúncio avulso",
  "avulso.publico": "Quem pode anunciar avulso",
  "destaque.cancelar_pendente_horas": "Prazo para pagar o destaque",
  "destaque.pendentes_max": "Destaques pendentes por vendedor",
  "destaque.reserva_minutos": "Reserva da vaga de destaque",
  "destaque.reserva_renovacoes_max": "Renovações da reserva",
  "destaque.reservas_max_por_vendedor": "Reservas por vendedor",
  "destaque.subir_intervalo_horas": "Intervalo entre subidas",
  "destaque.subir_resultado_dias": "Medição após subir o anúncio",
  "loja.plano_teste": "Plano de teste da loja",
  "mensagens.vencido_dias_max": "Prazo para avisar sobre plano vencido",
  "pf.plano_inicial": "Plano inicial da pessoa física",
  "pf.plano_apos_teste": "Plano da pessoa física após o teste",
  "planos.perguntas_frequentes": "Perguntas sobre planos",
  "teste.dias": "Duração do teste grátis",
  "contato.whatsapp_suporte": "WhatsApp do suporte",
  "contato.email_suporte": "E-mail do suporte",
  "compliance.email": "E-mail do canal jurídico",
  "compliance.consulta_minutos": "Duração da consulta",
  "compliance.meses_historico": "Período do histórico em meses",
  "compliance.max_linhas_historico": "Limite de linhas do histórico",
  "moderacao.palavras_bloqueadas": "Palavras bloqueadas no Radar",
  "moderacao.ia_ativa": "Análise automática de pendências antigas",
};

function resumo({ valor, chave }: Config, opcoes?: Opcao[]) {
  if (valor == null || valor === "") return "Sem valor";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (typeof valor === "number") {
    if (emCentavos(chave)) return reais(valor);
    const unidade = /dias(_max)?$/.test(chave) ? (valor === 1 ? " dia" : " dias")
      : chave.endsWith("horas") ? " h" : chave.endsWith("minutos") ? " min" : "";
    return valor.toLocaleString("pt-BR", { maximumFractionDigits: 12 }) + unidade;
  }
  if (typeof valor === "object") {
    const n = Object.keys(valor).length;
    return n === 1 ? "1 item" : `${inteiro(n)} itens`;
  }
  if (chave === "avulso.publico" && (valor === "pf" || valor === "todos")) return valor === "pf" ? "Pessoa física" : "Todos";
  return opcoes?.find(o => o.valor === valor)?.nome ?? "Preenchido";
}

function valorRegional(c: Config, opcoes?: Opcao[]) {
  const tipo = tipoDaChave(c.chave, c.valor);
  if (tipo === "simnao" || tipo === "numero" || tipo === "centavos") return resumo(c);
  return opcoes?.find(o => o.valor === c.valor)?.nome ?? (valorParaForm(tipo, c.valor).replaceAll("\n", " · ") || "Sem valor");
}

const abrir = "flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo py-1 text-sm font-semibold text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0 group-open/ajuste:rotate-180" />;
const voltar = <LinkArea href="/admin/configuracoes" className="inline-flex min-h-toque min-w-toque items-center gap-1 text-sm font-semibold text-laranja-escuro hover:underline">
  <ChevronLeft className="size-4 shrink-0" aria-hidden />Configurações
</LinkArea>;

export default async function ConfiguracoesPage({ searchParams }: { searchParams: Promise<{ grupo?: string | string[] }> }) {
  const { supabase } = await exigirAdmin();
  const { grupo } = await searchParams;
  if (!grupo) return <>
    <Titulo>Configurações</Titulo>
    <div className="space-y-2">
      {AREAS.map(({ nome, links }) => (
        <section key={nome}>
          <h2 className="mb-1 text-base text-beringela">{nome}</h2>
          <LinksDeAjustes nome={nome} links={links} />
        </section>
      ))}
      <Grupos />
    </div>
  </>;
  if (typeof grupo !== "string" || !Object.hasOwn(NOMES_GRUPO, grupo)) {
    return <Vazio titulo="Grupo de ajustes não encontrado">{voltar}</Vazio>;
  }

  // Os valores pertencem só ao grupo aberto. Os modelos da Lia têm editor próprio.
  const [ajustes, locais, planos, administradorPrincipal] = await Promise.all([
    supabase.from("configuracoes").select("id, chave, microrregiao_id, valor, descricao, publico, atualizado_em").eq("grupo", grupo).order("chave"),
    supabase.from("microrregioes").select("id, nome").order("nome"),
    grupo === "planos" ? supabase.from("planos").select("codigo, nome").neq("codigo", "promocional").order("nome") : null,
    eSuperAdmin(supabase),
  ]);
  // Ambiente de pagamento e acesso a documentos aparecem só para o administrador principal (o servidor e o banco recusam de qualquer forma).
  const lista = ((ajustes.data ?? []) as Config[]).filter((c) => administradorPrincipal || !CHAVES_SO_ADMIN_PRINCIPAL.has(c.chave));
  const opcoesPlano = planos?.data?.map(p => ({ valor: p.codigo, nome: p.nome }));
  const regioes = locais.data ?? [];
  const nomesRegiao = new Map(regioes.map(r => [r.id, r.nome]));
  const globais = lista.filter(c => c.microrregiao_id === null && configGenericaEditavel(c.chave));
  const textosRadar = lista.filter(c => c.microrregiao_id === null && c.chave.startsWith("radar.aviso."));
  const excecoes = new Map<string, Config[]>();
  for (const c of lista) {
    if (!c.microrregiao_id) continue;
    const itens = excecoes.get(c.chave) ?? [];
    itens.push(c);
    excecoes.set(c.chave, itens);
  }

  function linha(c: Config, radar = false) {
    const tipo = tipoDaChave(c.chave, c.valor);
    const descricao = c.descricao?.replace(/\b(?:OLAKI|OLAQUI|OL-AQUI|OL-AKI)\b/gi, "Mercado da Região");
    const rotulo = Object.hasOwn(TITULOS, c.chave) ? TITULOS[c.chave] : descricao || c.chave;
    const opcoes = CHAVES_DE_PLANO.has(c.chave) ? opcoesPlano : OPCOES_FIXAS[c.chave];
    const semPlanos = CHAVES_DE_PLANO.has(c.chave) && !opcoes?.length;
    const regional = permiteExcecaoRegional(c.chave);
    // Exceções que já existem continuam visíveis (e removíveis) mesmo quando a chave não aceita exceção nova.
    const especiais = excecoes.get(c.chave) ?? [];
    const ocupadas = new Set(especiais.map(e => e.microrregiao_id));
    const livres = regional ? regioes.filter(r => !ocupadas.has(r.id)) : [];
    return (
      <details id={c.chave} key={c.id} className="group/ajuste scroll-mt-3 py-1 target:bg-selecao">
        <summary className={abrir}>
          <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
            <span className="min-w-0 flex-1 basis-36 @max-3xs/painel:basis-full">
              <TextoConfiguracao texto={rotulo} />
              {especiais.length > 0 && <span className="block text-legenda font-normal text-texto-suave">
                {especiais.length === 1 ? "1 exceção regional" : `${especiais.length} exceções regionais`}
              </span>}
            </span>
            {!radar && <span className={emCentavos(c.chave) ? "text-lg font-bold tabular-nums" : "text-sm font-normal text-texto-suave tabular-nums"}>
              {semPlanos ? "Planos indisponíveis" : resumo(c, opcoes)}
            </span>}
          </span>
          {seta}
        </summary>
        <div className="space-y-2 py-2">
          {descricao && rotulo !== descricao && <p className="text-sm text-texto-suave"><TextoConfiguracao texto={descricao} /></p>}
          {!radar && !semPlanos && <FormConfig id={c.id} chave={c.chave} tipo={tipo} valor={c.valor} opcoes={opcoes} rotulo={rotulo} versao={c.atualizado_em} />}
          {especiais.map(e => {
            const nome = nomesRegiao.get(e.microrregiao_id!) ?? "Região não identificada";
            const identificada = nomesRegiao.has(e.microrregiao_id!);
            return <section key={e.id} className="space-y-2 rounded-campo bg-selecao p-2">
              <h3 className="text-sm font-semibold text-beringela">{nome}</h3>
              {identificada && radar && <FormConfig id={e.id} chave={e.chave} tipo={tipoDaChave(e.chave, e.valor)} valor={e.valor} rotulo={`${rotulo} em ${nome}`} versao={e.atualizado_em} />}
              {!radar && <p className="text-sm">{valorRegional(e, opcoes)}</p>}
              {identificada && <RemoverExcecao id={e.id} regiao={nome} rotulo={rotulo} />}
            </section>;
          })}
          {!semPlanos && livres.length > 0 && <FormExcecao chave={c.chave} tipo={tipo} valor={c.valor} rotulo={rotulo} regioes={livres} opcoes={opcoes} />}
          <p className="text-legenda text-texto-suave">{c.publico ? "Visível no site" : "Só no sistema"} · {quando(c.atualizado_em)} · <TextoConfiguracao texto={c.chave} /></p>
        </div>
      </details>
    );
  }

  const erros = [ajustes.error && "ajustes", locais.error && "regiões", planos?.error && "planos"].filter(Boolean);
  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <Titulo>{NOMES_GRUPO[grupo]}</Titulo>
        {voltar}
      </div>
      <Grupos atual={grupo} />
      {erros.length > 0 && <Aviso tipo="erro">
        Não foi possível consultar {erros.join(", ")}.{" "}
        <a className="inline-flex min-h-toque min-w-toque items-center font-semibold underline" href={`/admin/configuracoes?grupo=${grupo}`}>Tentar novamente</a>
      </Aviso>}
      {grupo === "robo" && <Link href="/admin/robo" className="inline-flex min-h-toque items-center text-sm font-semibold text-laranja-escuro underline">Configurar Lia</Link>}
      {grupo === "radar" && <Link href="/admin/mensagens" className="inline-flex min-h-toque items-center text-sm font-semibold text-laranja-escuro underline">Editar mensagens gerais do Radar</Link>}
      {grupo === "ia" && <p className="text-sm text-texto-suave">Escolha o modelo de cada recurso. Se a IA falhar, a equipe revisa anúncios e lojas e o Radar segue sem IA.</p>}
      {globais.length > 0 && <Cartao className="divide-y divide-borda py-0 @max-3xs/area:px-2">
        {globais.map(c => linha(c))}
      </Cartao>}
      {grupo === "ia" && <Cartao className="py-1">
        <details id="modelos-fixos" className="group/ajuste">
          <summary className={abrir}><span className="flex-1">Recursos com modelo fixo</span>{seta}</summary>
          <ul className="divide-y divide-borda">
            {MODELOS_FIXOS_IA.map(f => <li key={f.nome} className="py-2 text-sm text-beringela">
              <p className="font-semibold">{f.nome} · <span className="font-normal">{f.modelo}</span></p>
              <p className="text-texto-suave">{f.motivo}</p>
            </li>)}
          </ul>
        </details>
      </Cartao>}
      {textosRadar.length > 0 && <Cartao className="py-1">
        <h2 className="py-2 text-base font-semibold text-beringela">Mensagens do Radar por região</h2>
        <div className="divide-y divide-borda">{textosRadar.map(c => linha(c, true))}</div>
      </Cartao>}
      {!ajustes.error && !globais.length && !textosRadar.length && !["ia", "robo", "radar"].includes(grupo) && (
        <Vazio titulo="Nenhum ajuste disponível" className="p-2">
          <LinkArea href="/admin/configuracoes" className="inline-flex min-h-toque items-center text-sm font-semibold text-laranja-escuro underline">Ver outros grupos</LinkArea>
        </Vazio>
      )}
    </div>
  );
}
