import Link from "next/link";
import { LinkArea } from "@/components/admin/link-area";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { eSuperAdmin, exigirAdmin } from "@/lib/admin/auth";
import { CHAVES_DE_PLANO, CHAVES_SO_ADMIN_PRINCIPAL, NOMES_GRUPO, OPCOES_FIXAS } from "@/lib/admin/config";
import { MODELOS_FIXOS_IA } from "@/lib/ia-modelos";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { configGenericaEditavel } from "@/lib/admin/config-visibilidade";
import { Vazio } from "@/components/ui/vazio";
import { classeAbrir as abrir, LinhaAjuste, setaAjuste as seta, type Config } from "./linha-ajuste";

export const metadata = { title: "Configurações" };

const AREAS = [
  { nome: "Comercial e catálogo", links: [
    ["Planos", "/admin/planos"], ["Teste grátis e avulsos", "/admin/configuracoes?grupo=planos"],
    ["Destaques", "/admin/destaques"], ["Regiões e cidades", "/admin/regioes"],
    ["Categorias e campos", "/admin/categorias"], ["Categorias sugeridas", "/admin/categorias/sugeridas"],
    ["Mercado Premiado", "/admin/premiado"],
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
    const opcoes = CHAVES_DE_PLANO.has(c.chave) ? opcoesPlano : OPCOES_FIXAS[c.chave];
    return <LinhaAjuste key={c.id} config={c} excecoes={excecoes.get(c.chave)} regioes={regioes} opcoes={opcoes}
      semPlanos={CHAVES_DE_PLANO.has(c.chave) && !opcoes?.length} radar={radar} />;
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
      {grupo === "premiado" && <LinkArea href="/admin/premiado?aba=regras" className="inline-flex min-h-toque items-center text-sm font-semibold text-laranja-escuro underline">Abrir as regras do Mercado Premiado</LinkArea>}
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
      {!ajustes.error && !globais.length && !textosRadar.length && !["ia", "robo", "radar", "premiado"].includes(grupo) && (
        <Vazio titulo="Nenhum ajuste disponível" className="p-2">
          <LinkArea href="/admin/configuracoes" className="inline-flex min-h-toque items-center text-sm font-semibold text-laranja-escuro underline">Ver outros grupos</LinkArea>
        </Vazio>
      )}
    </div>
  );
}
