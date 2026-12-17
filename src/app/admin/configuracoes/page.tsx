import Link from "next/link";
import { ChevronDown, ChevronRight } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { CHAVES_DE_MODELO, CHAVES_DE_PLANO, NOMES_GRUPO, OPCOES_FIXAS, tipoDe, valorParaForm, type Opcao } from "@/lib/admin/config";
import { quando } from "@/lib/admin/formato";
import { MODELOS_FIXOS_IA } from "@/lib/ia-modelos";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { configGenericaEditavel, permiteExcecaoRegional } from "@/lib/admin/config-visibilidade";
import { removerExcecao } from "./actions";
import { FormConfig, FormExcecao } from "./form-config";

export const metadata = { title: "Configurações" };

type Config = {
  id: string;
  chave: string;
  microrregiao_id: string | null;
  valor: unknown;
  descricao: string | null;
  grupo: string;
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
    ["Textos e página inicial", "/admin/textos"], ["Mensagens automáticas", "/admin/mensagens"],
    ["Configurar Lia", "/admin/robo"], ["Modelos de IA", "/admin/configuracoes?grupo=ia"],
  ] },
  { nome: "Equipe e privacidade", links: [
    ["Equipe e permissões", "/admin/equipe"], ["Contatos da equipe", "/admin/configuracoes?grupo=geral"],
    ["Consultas e histórico", "/admin/compliance"],
  ] },
] as const;

function LinksDeAjustes({ nome, links, atual }: { nome: string; links: readonly (readonly [string, string])[]; atual?: string }) {
  return (
    <nav aria-label={nome} className="grid gap-2 min-[19rem]:grid-cols-2 lg:grid-cols-3">
      {links.map(([rotulo, href]) => (
        <Link key={href} href={href} prefetch={false} aria-current={atual === href ? "page" : undefined}
          className="flex min-h-toque min-w-0 items-center justify-between gap-1 rounded-campo border border-borda bg-cartao px-2 py-1 text-sm font-semibold [overflow-wrap:anywhere] text-beringela hover:bg-selecao aria-[current=page]:bg-selecao md:px-3">
          {rotulo}<ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
        </Link>
      ))}
    </nav>
  );
}

function Grupos({ grupos, atual }: { grupos: string[]; atual?: string }) {
  return (
    <details key={atual} className="group/grupos [&>nav]:mt-2">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-laranja-escuro [&::-webkit-details-marker]:hidden">
        {atual ? "Trocar grupo de ajustes" : "Ajustes avançados"}
        <ChevronDown className="size-4 shrink-0 group-open/grupos:rotate-180" aria-hidden />
      </summary>
      <LinksDeAjustes nome="Ajustes avançados" atual={atual && `/admin/configuracoes?grupo=${atual}`}
        links={grupos.map(g => [NOMES_GRUPO[g] ?? g, `/admin/configuracoes?grupo=${g}`])} />
    </details>
  );
}

export default async function ConfiguracoesPage({ searchParams }: { searchParams: Promise<{ grupo?: string }> }) {
  const { supabase } = await exigirAdmin();
  const { grupo } = await searchParams;
  if (!grupo) return <>
    <Titulo>Configurações</Titulo>
    <div className="space-y-3 md:space-y-5">
      {AREAS.map(({ nome, links }) => (
        <section key={nome}>
          <h2 className="mb-2 text-base text-beringela">{nome}</h2>
          <LinksDeAjustes nome={nome} links={links} />
        </section>
      ))}
      <Grupos grupos={Object.keys(NOMES_GRUPO)} />
    </div>
  </>;
  const [{ data: configs, error: erroConfigs }, { data: regioes }, { data: planos }, { data: modelos }] = await Promise.all([
    supabase.from("configuracoes").select("*").order("chave"),
    supabase.from("microrregioes").select("id, nome").order("nome"),
    supabase.from("planos").select("codigo, nome").neq("codigo", "promocional").order("nome"),
    supabase.from("robo_modelos").select("provedor, modelo, nome").eq("ativo", true).order("nome"),
  ]);
  const opcoesPlano: Opcao[] = (planos ?? []).map((p) => ({ valor: p.codigo, nome: `${p.nome} (${p.codigo})` }));
  const opcoesModelo: Opcao[] = (modelos ?? []).map((m) => ({ valor: m.modelo, nome: `${m.nome} · ${m.provedor}` }));
  const opcoesDe = (chave: string): Opcao[] | undefined =>
    OPCOES_FIXAS[chave] ?? (CHAVES_DE_PLANO.has(chave) ? opcoesPlano : CHAVES_DE_MODELO.has(chave) ? opcoesModelo : undefined);
  const lista = (configs ?? []) as Config[];
  const nomesRegiao = new Map((regioes ?? []).map((r) => [r.id, r.nome]));
  const grupos = [...new Set(lista.map((c) => c.grupo))].sort(
    (a, b) => Object.keys(NOMES_GRUPO).indexOf(a) - Object.keys(NOMES_GRUPO).indexOf(b),
  );
  const grupoAtual = grupo;
  const globais = lista.filter((c) => c.grupo === grupoAtual && c.microrregiao_id === null && configGenericaEditavel(c.chave));
  const textosRadar = lista.filter(c => c.grupo === grupoAtual && c.microrregiao_id === null && c.chave.startsWith("radar.aviso."));

  return (
    <>
      <Link href="/admin/configuracoes" className="mb-2 inline-flex min-h-toque min-w-toque items-center text-sm font-semibold text-laranja-escuro hover:underline">Todas as configurações</Link>
      <Titulo>{NOMES_GRUPO[grupoAtual] ?? "Ajustes avançados"}</Titulo>
      {erroConfigs && <Aviso tipo="erro">Não foi possível carregar os ajustes. Tente novamente.</Aviso>}
      {grupoAtual === "robo" && <p className="mb-4 text-sm text-texto-suave">Modelo, orçamento e textos ficam em <Link href="/admin/robo" className="inline-flex min-h-toque items-center font-semibold underline">Configurar Lia</Link>.</p>}
      {grupoAtual === "ia" && <p className="mb-4 text-sm text-texto-suave">Cada recurso usa o modelo escolhido aqui. Sem escolha, usa o GPT-6 Luna. Se o modelo falhar, o recurso segue como antes da IA: o anúncio ou a loja vai para a revisão da equipe e o Radar funciona sem IA.</p>}
      {grupoAtual === "radar" && <p className="mb-4 text-sm text-texto-suave">Os textos dos avisos ficam em <Link href="/admin/mensagens" className="inline-flex min-h-toque items-center font-semibold underline">Mensagens automáticas</Link>.</p>}

      <Grupos grupos={grupos} atual={grupoAtual} />

      <div className="mt-2 space-y-2 md:space-y-4">
        {globais.map((c) => {
          const tipo = tipoDe(c.valor);
          const excecoes = lista.filter((e) => e.chave === c.chave && e.microrregiao_id !== null);
          return (
            <Cartao key={c.id} id={c.chave}>
              <div className="mb-2">
                <h2 className="font-semibold [overflow-wrap:anywhere] text-beringela">{c.chave === "moderacao.palavras_bloqueadas" ? "Palavras bloqueadas no Radar" : c.chave === "moderacao.ia_ativa" ? "Análise automática de pendências antigas" : c.descricao ?? c.chave}</h2>
                <details className="text-legenda [overflow-wrap:anywhere] text-texto-suave"><summary className="min-h-toque cursor-pointer py-3">Detalhes do ajuste</summary>
                  {c.chave} · {c.publico ? "visível no site" : "só no sistema"} · alterado em {quando(c.atualizado_em)}
                </details>
              </div>
              <FormConfig id={c.id} chave={c.chave} tipo={tipo} valor={c.valor} opcoes={opcoesDe(c.chave)} />

              {permiteExcecaoRegional(c.chave) && excecoes.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {excecoes.map((e) => (
                    <li key={e.id} className="flex min-h-toque flex-wrap items-center gap-3 rounded-card bg-selecao pr-1 pl-3 text-sm text-beringela">
                      <span className="font-semibold">{nomesRegiao.get(e.microrregiao_id!) ?? "Região"}:</span>
                      <span className="truncate font-mono text-legenda">{nomeValor(tipoDe(e.valor), e.valor, opcoesDe(c.chave))}</span>
                      <form action={removerExcecao} className="ml-auto">
                        <input type="hidden" name="id" value={e.id} />
                        <button className="min-h-toque px-3 text-sm font-semibold text-perigo underline">remover</button>
                      </form>
                    </li>
                  ))}
                </ul>
              )}
              {permiteExcecaoRegional(c.chave) && (regioes ?? []).length > 0 && (
                <div className="mt-2">
                  <FormExcecao chave={c.chave} tipo={tipo} valor={c.valor} regioes={regioes ?? []} opcoes={opcoesDe(c.chave)} />
                </div>
              )}
            </Cartao>
          );
        })}
        {grupoAtual === "ia" && <Cartao id="modelos-fixos">
          <h2 className="font-semibold text-beringela">Recursos com modelo fixo</h2>
          <p className="mt-1 mb-3 text-sm text-texto-suave">Estes recursos não trocam de modelo aqui.</p>
          <ul className="space-y-3">
            {MODELOS_FIXOS_IA.map((f) => <li key={f.nome} className="text-sm text-beringela">
              <p className="font-semibold">{f.nome}: <span className="font-normal">{f.modelo}</span></p>
              <p className="text-texto-suave">{f.motivo}</p>
            </li>)}
          </ul>
        </Cartao>}
        {textosRadar.length > 0 && <details className="rounded-card border border-borda bg-cartao p-4">
          <summary className="min-h-toque cursor-pointer py-3 font-semibold text-beringela">Textos específicos por região</summary>
          <p className="mt-2 text-sm text-texto-suave">Use apenas quando uma região precisar de mensagem diferente do modelo geral.</p>
          {textosRadar.map(c => <div key={c.id} className="mt-4 border-t border-borda pt-3">
            <p className="text-sm text-texto-suave">{c.chave}</p>
            {lista.filter(e => e.chave === c.chave && e.microrregiao_id !== null).map(e => <div key={e.id} className="mt-2">
              <p className="text-sm font-semibold">{nomesRegiao.get(e.microrregiao_id!) ?? "Região"}</p>
              <FormConfig id={e.id} chave={e.chave} tipo={tipoDe(e.valor)} valor={e.valor} />
              <form action={removerExcecao}><input type="hidden" name="id" value={e.id} /><button className="min-h-toque text-sm text-perigo underline">Usar texto geral</button></form>
            </div>)}
            <FormExcecao chave={c.chave} tipo={tipoDe(c.valor)} valor={c.valor} regioes={regioes ?? []} />
          </div>)}
        </details>}
      </div>
    </>
  );
}

function nomeValor(tipo: ReturnType<typeof tipoDe>, valor: unknown, opcoes?: Opcao[]) {
  const texto = valorParaForm(tipo, valor);
  if (tipo === "simnao") return valor ? "Sim" : "Não";
  return opcoes?.find((o) => o.valor === texto)?.nome ?? texto.replace(/\n/g, " · ");
}
