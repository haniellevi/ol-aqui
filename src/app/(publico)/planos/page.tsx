import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { Check, ChevronDown, Minus } from "lucide-react";
import { lojaEscolhida } from "@/lib/dados/loja-ativa";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { gratuidadeRegional, minhaGratuidade } from "@/lib/dados/gratuidade";
import { regiaoAtual } from "@/lib/dados/regiao";
import { seguro } from "@/lib/dados/seguro";
import { perguntasDosPlanos, planosPublicos } from "@/lib/dados/vitrine-completa";
import { preco } from "@/lib/formato";
import type { PlanoPublico } from "@/lib/tipos-vitrine";
import { AtalhoLiaMovel } from "@/components/aki/botao-abrir-aki";
import { GratuidadePlano } from "@/components/cobranca/gratuidade-plano";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { Voltar } from "@/components/ui/voltar";

// Página pública dos planos. Tudo vem da tabela planos (painel, tela 2) e as perguntas da
// configuração planos.perguntas_frequentes: nenhum preço ou limite fica no código.
// Botão de cada plano: vendedor logado → Meu plano (assinar); logado sem loja → abrir loja;
// visitante → entrar e voltar para cá.

export const metadata: Metadata = {
  title: "Planos",
  description: "Veja os planos do Mercado da Região para vender na sua região: anúncios, Radar de Negócios e vitrine da loja.",
  alternates: { canonical: "/planos" },
};

type Props = { searchParams: Promise<{ origem?: string | string[] }> };

function lerOrigem(v: string | string[] | undefined): string | null {
  const o = Array.isArray(v) ? v[0] : v;
  return o && /^[a-z0-9_-]{1,30}$/.test(o) ? o : null;
}

function textoPreco(p: PlanoPublico): { valor: string; periodo: string | null } {
  const periodo = `por ${p.periodo_dias} ${p.periodo_dias === 1 ? "dia" : "dias"}`;
  if (p.preco_centavos === 0) return { valor: "Grátis", periodo: p.e_teste ? periodo : null };
  return { valor: preco(p.preco_centavos), periodo };
}

/** Opções à venda. Cortesia e benefício promocional são da conta. */
function temRadar(p: PlanoPublico): boolean {
  return p.acesso_radar && !p.e_teste && p.preco_centavos > 0;
}

function quantos(n: number | null, um: string, varios: string): string {
  return n === null ? `${varios.charAt(0).toUpperCase()}${varios.slice(1)} sem limite` : `Até ${n} ${n === 1 ? um : varios}`;
}

export default async function PaginaPlanos({ searchParams }: Props) {
  const [sp, { userId }] = await Promise.all([searchParams, auth()]);
  const origem = lerOrigem(sp.origem);
  const [planos, perguntas, conta, escolhida, regiao] = await Promise.all([
    planosPublicos(), perguntasDosPlanos(), userId ? meuPerfilEVitrine() : null, userId ? lojaEscolhida().catch(() => null) : null,
    !userId ? seguro(regiaoAtual, null) : null,
  ]);
  const ajudada = escolhida && !escolhida.dono ? escolhida : null;
  const voltar = `/planos${origem ? `?origem=${origem}` : ""}`;
  const linkCupom = "/minha-conta/plano#cupom";
  const entrar = `/entrar?redirect_url=${encodeURIComponent(voltar)}`;
  const vendedor = !!conta?.vitrine;
  const loja = conta?.vitrine?.tipo === "loja";
  const atual = conta?.plano?.codigo ?? null;
  // A cidade selecionada na busca não muda a região da loja nem da conta.
  const campanha = await seguro(async () => {
    if (conta?.vitrine) return loja ? minhaGratuidade() : null;
    const id = conta?.perfil?.microrregiao_id ?? regiao?.id;
    return id ? gratuidadeRegional(id) : undefined;
  }, undefined);
  const beneficio = planos.find((p) => p.codigo === campanha?.plano_codigo);
  const indisponivel = campanha === undefined || (!!campanha && !beneficio);

  const paraRadar = (p: PlanoPublico) => origem === "radar" && temRadar(p) &&
    (!vendedor || p.publico === "todos" || p.publico === (loja ? "pj" : "pf"));
  const opcoesRadar = planos.filter(paraRadar);

  const elegivel = (p: PlanoPublico) => !vendedor || p.publico === "todos" || p.publico === (loja ? "pj" : "pf");
  const principais = planos.filter((p) => elegivel(p) && (!vendedor || !p.e_teste || p.codigo === atual));
  const grupos = [
    { titulo: vendedor && !campanha ? "Compare com seu plano" : "Para lojas", planos: vendedor ? principais : planos.filter((p) => p.publico !== "pf") },
    { titulo: vendedor ? "Outros perfis e períodos de teste" : "Para pessoas físicas", planos: vendedor ? planos.filter((p) => !principais.includes(p)) : planos.filter((p) => p.publico === "pf") },
  ].filter((g) => g.planos.length);
  const recomendado = campanha === null ? principais.find((p) => p.recomendado && p.codigo !== atual) : null;
  const prioridade = (p: PlanoPublico) => paraRadar(p) ? 0 : p.codigo === atual ? 1 : p === recomendado ? 2 : p.preco_centavos > 0 ? 3 : 4;
  for (const grupo of grupos) grupo.planos.sort((a, b) => prioridade(a) - prioridade(b));

  function acao(p: PlanoPublico): { href: string; texto: string } | null {
    if (campanha && p.publico !== "pf") return null;
    if (indisponivel && p.preco_centavos > 0) return null;
    if (atual === p.codigo) return null;
    if (vendedor && p.publico !== "todos" && p.publico !== (loja ? "pj" : "pf")) return null;
    if (!userId) return { href: entrar, texto: p.preco_centavos > 0 ? "Entrar para assinar" : "Entrar e começar" };
    if (ajudada && !vendedor) return p.publico === "pf" ? { href: "/quero-vender", texto: "Vender por conta própria" }
      : { href: "/quero-vender/loja", texto: "Abrir minha própria loja" };
    if (p.e_teste) return vendedor ? null : { href: "/quero-vender/loja", texto: "Abrir minha loja grátis" };
    if (p.publico === "pj" && p.preco_centavos === 0) return vendedor ? null : { href: "/quero-vender/loja", texto: "Criar loja grátis" };
    if (p.publico === "pf" && p.preco_centavos === 0) return vendedor ? null : { href: "/quero-vender", texto: "Começar a vender" };
    if (!vendedor) return { href: p.publico === "pf" ? "/quero-vender" : "/quero-vender/loja", texto: "Começar a vender" };
    return { href: `/minha-conta/plano?origem=${encodeURIComponent(origem ?? "planos")}&plano=${encodeURIComponent(p.codigo)}`, texto: `Quero o ${p.nome.replace(/^Plano\s+/i, "")}` };
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-2 [overflow-wrap:anywhere] sm:py-4 md:gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-1 md:gap-x-3">
        {ajudada ? <Botao href="/minha-conta/loja" variante="texto" tamanho="toque">Voltar à loja</Botao> : <Voltar />}
        {!beneficio && <Botao href={userId ? linkCupom : `/entrar?redirect_url=${encodeURIComponent(linkCupom)}`} variante="texto" tamanho="toque">
          Usar cupom
        </Botao>}
        <AtalhoLiaMovel />
      </div>
      <header className="flex flex-col gap-1">
        <h1 className="text-titulo font-semibold text-beringela">{beneficio ? "Planos" : "Compare os planos"}</h1>
        {ajudada && <p className="text-sm">
          Planos para sua conta. Só o proprietário pode mudar o plano de <strong>{ajudada.nome}</strong>.
        </p>}
        {!beneficio && <p className="text-sm text-texto-suave">Sem renovação automática.</p>}
        {indisponivel && <p role="alert" className="text-sm text-aviso">Não foi possível confirmar a oferta da sua região. Atualize a página antes de assinar.</p>}
        {!beneficio && origem === "vitrine" && (
          <p className="mt-2 rounded-card bg-selecao p-3 text-sm text-beringela">
            Veja quais planos permitem enviar uma imagem de capa, criar seções e fixar produtos no topo da loja.
          </p>
        )}
        {!beneficio && origem === "radar" && (
          <p className="mt-2 rounded-card bg-selecao p-3 text-sm text-beringela">
            {opcoesRadar.length ? "Para enviar propostas, confira o plano e a verificação da loja ou do vendedor. Se tiver cortesia, consulte o prazo em Meu plano." : "Não há plano com Radar à venda para este perfil. Confira se há algum benefício em Meu plano."}
          </p>
        )}
      </header>

      {campanha && beneficio && (
        <GratuidadePlano campanha={campanha} plano={beneficio} regiao={regiao?.nome}>
          <p>Depois, voltam a valer as condições da sua conta.</p>
          <Botao href={!userId ? entrar : loja ? "/minha-conta/plano" : "/quero-vender/loja"} tamanho="acao" larguraTotal>
            {!userId ? "Entrar para começar" : loja ? "Abrir Meu plano" : ajudada ? "Abrir minha própria loja" : "Criar minha loja"}
          </Botao>
        </GratuidadePlano>
      )}

      {planos.length === 0 ? (
        <Vazio titulo="Os planos estão sendo atualizados" texto="Volte daqui a pouco ou fale com o suporte do Mercado da Região.">
          <Botao href="/ajuda" tamanho="toque">
            Ir para a Ajuda
          </Botao>
        </Vazio>
      ) : (
        <Comparacao recolhida={!!beneficio}>
          {grupos.map((grupo) => (
          <section key={grupo.titulo} className="flex flex-col gap-2 md:gap-3" aria-label={grupo.titulo}>
            <h2 className="text-base font-semibold text-beringela md:text-lg md:font-bold">{grupo.titulo}</h2>
            <ul className={grupo.planos.length === 2 ? "grid gap-2 md:gap-3 sm:grid-cols-2 lg:gap-4" : "grid gap-2 md:gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4"}>
          {grupo.planos.map((p) => {
            const valor = textoPreco(p);
            const cta = acao(p);
            const destaque = p === recomendado;
            const eAtual = !beneficio && atual === p.codigo;
            return (
              <li
                key={p.codigo}
                className={`flex min-w-0 flex-col gap-2 rounded-card border bg-cartao p-2 sm:p-4 ${destaque ? "border-beringela" : "border-borda"}`}
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <h3 className="text-base font-semibold text-beringela md:text-lg">{p.nome}</h3>
                    {destaque && <Badge>Recomendado</Badge>}
                  </div>
                  {vendedor && !elegivel(p) && (
                    <p className="text-sm text-texto-suave">{p.publico === "pf" ? "Para pessoa física" : "Para lojas e empresas"}</p>
                  )}
                  <p className="flex flex-wrap items-baseline gap-x-1.5">
                    <strong className="text-2xl font-bold text-beringela tabular-nums">{valor.valor}</strong>
                    {valor.periodo && <span className="text-sm text-texto-suave">{valor.periodo}</span>}
                  </p>

                </div>

                <ul className="flex flex-col gap-1 text-sm md:gap-1.5">
                  <Item sim>{p.limite_anuncios === null ? "Anúncios sem limite" : quantos(p.limite_anuncios, "anúncio no ar", "anúncios no ar")}</Item>
                  {/* Só plano pago atende o Radar (pode_atender_radar): teste e grátis não prometem Radar. */}
                  <Item sim={temRadar(p)}>
                    {temRadar(p)
                      ? p.propostas_radar_mes === null
                        ? "Responda a pedidos no Radar sem limite de propostas"
                        : `Radar de Negócios: ${p.propostas_radar_mes} ${p.propostas_radar_mes === 1 ? "proposta" : "propostas"} por mês`
                      : "Sem Radar de Negócios"}
                  </Item>
                  {(p.vitrine_fixados_max ?? 0) > 0 && p.publico !== "pf" && <Item sim>{quantos(p.vitrine_fixados_max, "produto no topo da loja", "produtos no topo da loja")}</Item>}
                  {temRadar(p) && p.aviso_radar_na_hora && <Item sim>Aviso na hora de pedido novo no Radar</Item>}
                </ul>

                {(p.descricao || p.publico !== "pf") && (
                  <details className="group -my-1 border-y border-borda">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-campo text-sm font-semibold text-beringela focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro [&::-webkit-details-marker]:hidden">
                      {p.publico === "pf" ? "Detalhes do plano" : "Detalhes e recursos da vitrine"}
                      <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
                    </summary>
                    {p.descricao && <p className="pb-2 text-sm text-texto-suave">{p.descricao}</p>}
                    {p.publico !== "pf" && <ul className="flex flex-col gap-1.5 pb-3 text-sm">
                      <Item sim>Modelos de capa e informações da loja</Item>
                      <Item sim={p.vitrine_foto_fachada}>{p.vitrine_foto_fachada ? "Envio de imagem de capa" : "Sem envio de imagem de capa"}</Item>
                      <Item sim={p.vitrine_secoes_max !== 0}>
                        {p.vitrine_secoes_max === 0 ? "Sem seções próprias" : quantos(p.vitrine_secoes_max, "seção própria", "seções próprias")}
                      </Item>
                      <Item sim={p.vitrine_fixados_max !== 0}>
                        {p.vitrine_fixados_max === 0 ? "Sem produtos no topo" : quantos(p.vitrine_fixados_max, "produto no topo", "produtos no topo")}
                      </Item>
                    </ul>}
                  </details>
                )}

                {(eAtual || cta) && <div className="mt-auto">
                  {eAtual ? (
                    <p className="inline-flex min-h-11 items-center font-semibold text-verde-escuro">Seu plano atual</p>
                  ) : cta ? (
                    <Botao href={cta.href} variante={destaque ? "primario" : "secundario"} tamanho="toque" className="w-full">
                      {cta.texto}
                    </Botao>
                  ) : null}
                </div>}
              </li>
            );
          })}
            </ul>
          </section>
          ))}
        </Comparacao>
      )}

      {loja && !beneficio && (
        <p className="text-base text-texto-suave">
          Quer ver o seu uso e os pagamentos?{" "}
          <Link href="/minha-conta/plano" className="inline-flex min-h-11 items-center font-semibold text-laranja-escuro underline underline-offset-4">
            Abrir Meu plano
          </Link>
        </p>
      )}

      {perguntas.length > 0 && (
        <section aria-labelledby="titulo-perguntas" className="flex flex-col gap-2 md:gap-3">
          <h2 id="titulo-perguntas" className="text-base font-semibold md:text-lg">
            Perguntas frequentes
          </h2>
          <ul className="flex flex-col divide-y divide-borda overflow-hidden rounded-card border border-borda bg-cartao">
            {perguntas.map((q) => (
              <li key={q.pergunta}>
                <details className="group">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 py-2 text-base font-semibold focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro md:gap-3 [&::-webkit-details-marker]:hidden">
                    {q.pergunta}
                    <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
                  </summary>
                  <p className="px-4 pb-4 text-base text-texto-suave">{q.resposta}</p>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function Comparacao({ recolhida, children }: { recolhida: boolean; children: ReactNode }) {
  const lista = <div className="flex flex-col gap-3 md:gap-4">{children}</div>;
  if (!recolhida) return lista;
  return (
    <details className="group/comparacao">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 rounded-campo text-base font-semibold text-beringela focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro [&::-webkit-details-marker]:hidden">
        Ver planos e preços fora da campanha
        <ChevronDown className="size-4 shrink-0 group-open/comparacao:rotate-180" aria-hidden />
      </summary>
      {lista}
    </details>
  );
}

function Item({ sim, children }: { sim: boolean; children: ReactNode }) {
  return (
    <li className={`flex items-start gap-2 ${sim ? "" : "text-texto-suave"}`}>
      {sim ? (
        <Check className="mt-0.5 size-4 shrink-0 text-verde-escuro" aria-hidden />
      ) : (
        <Minus className="mt-0.5 size-4 shrink-0 text-texto-suave" aria-hidden />
      )}
      <span className="min-w-0">{children}</span>
    </li>
  );
}
