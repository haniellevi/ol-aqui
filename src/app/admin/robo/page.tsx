import { ChevronDown } from "lucide-react";
import { LinkArea } from "@/components/admin/link-area";
import { exigirAdmin } from "@/lib/admin/auth";
import { inteiro, paraReaisInput, quando, reais } from "@/lib/admin/formato";
import { Cartao, Titulo } from "@/components/admin/ui";
import { chavesConfiguradas } from "@/lib/aki/provedores";
import type { ModeloIA, PainelAki, ProvedorIA } from "@/lib/aki/tipos";
import { FormLigarGeral, FormLimites, FormModelo, FormModeloEscolhido, FormRegiao, FormResolverBusca, FormTextos } from "./forms";
import { Alert } from "@/components/ui/alert";

export const metadata = { title: "Assistente Lia" };

const NOME_PROVEDOR: Record<ProvedorIA, string> = { anthropic: "Anthropic", openrouter: "OpenRouter", openai: "OpenAI" };
const NOME_CHAVE: Record<ProvedorIA, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  openai: "OPENAI_API_KEY",
};

function Secao({ titulo, resumo, children }: { titulo: string; resumo?: string; children: React.ReactNode }) {
  return (
    <details className="py-1">
      <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo py-1 text-sm font-semibold text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
          <span>{titulo}</span>
          {resumo && <span className="text-legenda font-normal text-texto-suave tabular-nums">{resumo}</span>}
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 [[open]>&>svg]:rotate-180" />
      </summary>
      <div className="space-y-2 py-2 text-sm">{children}</div>
    </details>
  );
}

function Indicador({ nome, valor, detalhe }: { nome: string; valor: string; detalhe?: string }) {
  return <div className="min-w-0">
    <dt className="text-legenda text-texto-suave">{nome}</dt>
    <dd className="text-lg font-semibold text-beringela tabular-nums">{valor}
      {detalhe && <span className="ml-1 inline-block text-legenda font-normal text-texto-suave">{detalhe}</span>}
    </dd>
  </div>;
}

const texto = (v: unknown) => typeof v === "string" ? v : "";
const lista = (v: unknown) => Array.isArray(v) ? v.filter((s): s is string => typeof s === "string") : [];
const camposLimites = ["robo.limite_diario_pessoa", "robo.orcamento_mensal_centavos", "robo.alerta_percentual", "robo.cotacao_dolar", "robo.reserva_tokens_entrada"];
const camposTextos = ["robo.boas_vindas", "robo.aviso_ia", "robo.sugestoes", "robo.temas_proibidos"];

export default async function RoboPage() {
  const { supabase } = await exigirAdmin();
  const [painelR, modelosR, configR, regioesR] = await Promise.all([
    supabase.rpc("robo_painel", { p_dias: 14 }),
    supabase.from("robo_modelos").select("id, provedor, modelo, nome, le_imagem, usa_ferramentas, preco_entrada_usd, preco_saida_usd, preco_cache_leitura_usd, preco_cache_escrita_usd, fallback_servidor, ativo, observacao").order("provedor").order("nome"),
    supabase.from("configuracoes").select("chave, valor, microrregiao_id").like("chave", "robo.%"),
    supabase.from("microrregioes").select("id, nome").order("nome"),
  ]);

  const painel = (painelR.error ? null : painelR.data) as PainelAki | null;
  const modelos = (modelosR.data ?? []) as ModeloIA[];
  const regioes = (regioesR.data ?? []) as { id: string; nome: string }[];
  const chaves = chavesConfiguradas();

  const geral = new Map<string, unknown>();
  const excecoes = new Map<string, boolean>();
  for (const c of (configR.data ?? []) as { chave: string; valor: unknown; microrregiao_id: string | null }[]) {
    if (c.microrregiao_id === null) geral.set(c.chave, c.valor);
    else if (c.chave === "robo.ativo") excecoes.set(c.microrregiao_id, c.valor === true);
  }

  const ligado = geral.get("robo.ativo");
  const configurado = !configR.error && typeof ligado === "boolean";
  const temRegioes = !regioesR.error && !!regioesR.data;
  const temModelos = !modelosR.error && !!modelosR.data;
  const temLimites = configurado && camposLimites.every(c => Number.isFinite(geral.get(c)));
  const temTextos = configurado && camposTextos.every(c => geral.has(c));
  const tipos = ["conversa", "foto"] as const;
  const temSelecao = configurado && tipos.every(t => geral.has(`robo.provedor_${t}`) && geral.has(`robo.modelo_${t}`));
  const faltas = [
    !painel && "indicadores",
    !configurado && "configurações",
    !temRegioes && "regiões",
    !temModelos && "catálogo",
    configurado && !temLimites && "limites",
    configurado && !temTextos && "textos",
    configurado && !temSelecao && "seleção de modelos",
  ].filter(Boolean);
  const escolhiveis = modelos.filter(m => m.ativo && m.le_imagem && m.usa_ferramentas);
  const atual = (t: typeof tipos[number]) => `${texto(geral.get(`robo.provedor_${t}`))}|${texto(geral.get(`robo.modelo_${t}`))}`;
  const semModelo = tipos.filter(t => !escolhiveis.some(m => `${m.provedor}|${m.modelo}` === atual(t) && chaves[m.provedor]));
  const orcamento = painel?.orcamento_centavos ?? (temLimites ? Number(geral.get("robo.orcamento_mensal_centavos")) : null);
  const alerta = painel?.alerta_percentual ?? (temLimites ? Number(geral.get("robo.alerta_percentual")) : null);
  const uso = painel && orcamento && orcamento > 0 ? (painel.custo_mes_centavos / orcamento) * 100 : null;
  const estourou = uso !== null && uso >= 100;
  const perto = uso !== null && alerta !== null && uso >= alerta;
  const avaliacoes = painel ? painel.avaliacoes.boas + painel.avaliacoes.ruins : 0;

  const porProvedor = new Map<string, { custo: number; respostas: number }>();
  for (const l of painel?.por_provedor ?? []) {
    const p = porProvedor.get(l.provedor) ?? { custo: 0, respostas: 0 };
    p.custo += Number(l.custo) || 0;
    p.respostas += Number(l.respostas) || 0;
    porProvedor.set(l.provedor, p);
  }
  const dias = painel?.por_dia ?? [];
  const maxConversas = Math.max(1, ...dias.map(d => d.conversas));

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <Titulo>Assistente Lia</Titulo>
      {faltas.length > 0 && <Alert variant="destructive" className="text-sm">
        Não foi possível carregar {faltas.join(", ")}.
        <a href="/admin/robo" className="inline-flex min-h-toque items-center justify-self-start font-semibold underline">Tentar de novo</a>
      </Alert>}
      {(estourou || perto || orcamento === 0) && <Alert variant={estourou || orcamento === 0 ? "destructive" : "warning"} className="text-sm">
        {orcamento === 0 ? "Orçamento zerado. Ajuste o limite para permitir respostas pagas."
          : estourou ? "Orçamento mensal atingido. A Lia precisa de mais saldo para responder neste mês."
          : `Você já usou ${Math.floor(uso ?? 0)}% do orçamento do mês.`}
      </Alert>}
      {temModelos && temSelecao && semModelo.length > 0 && <Alert variant="warning" className="text-sm">
        Confira o modelo e a chave do provedor para {semModelo.join(" e ")}.
      </Alert>}
      {painel && <Cartao className="py-2" aria-label="Uso da Lia">
        <dl className="grid gap-2 md:grid-cols-4 @3xs/painel:max-md:grid-cols-2">
          <Indicador nome="Gasto no mês" valor={reais(painel.custo_mes_centavos)} detalhe={uso !== null ? `(${inteiro(Math.floor(uso))}%)` : undefined} />
          <Indicador nome="Orçamento do mês" valor={orcamento === null ? "Indisponível" : reais(orcamento)} />
          <Indicador nome="Respostas no mês" valor={inteiro(painel.respostas_mes)} />
          <Indicador nome="Avaliações" valor={inteiro(avaliacoes)} detalhe={avaliacoes ? `${Math.round((painel.avaliacoes.boas / avaliacoes) * 100)}% boas` : undefined} />
        </dl>
      </Cartao>}
      <div className="grid items-start gap-2 lg:grid-cols-2">
        <Cartao className="divide-y divide-borda py-0 @max-3xs/area:px-1" aria-label="Ajustes da Lia">
          {configurado && <FormLigarGeral ligado={ligado} />}
          {configurado && temRegioes && (
            <Secao titulo="Por região" resumo={excecoes.size === 1 ? "1 exceção" : `${inteiro(excecoes.size)} exceções`}>
              <p className="text-texto-suave">A escolha da região tem prioridade sobre a regra geral.</p>
              {regioes.map(r => (
                <FormRegiao key={r.id} id={r.id} nome={r.nome}
                  situacao={excecoes.has(r.id) ? (excecoes.get(r.id) ? "ligado" : "desligado") : "geral"} />
              ))}
              {!regioes.length && <p>Nenhuma região cadastrada.</p>}
            </Secao>
          )}
          {temLimites && <Secao titulo="Limites e orçamento" resumo={`${inteiro(Number(geral.get("robo.limite_diario_pessoa")))} por pessoa/dia`}>
            <FormLimites
              limite={Number(geral.get("robo.limite_diario_pessoa"))}
              orcamentoReais={paraReaisInput(Number(geral.get("robo.orcamento_mensal_centavos")))}
              alerta={Number(geral.get("robo.alerta_percentual"))}
              cotacao={Number(geral.get("robo.cotacao_dolar"))}
              reservaTokens={Number(geral.get("robo.reserva_tokens_entrada"))}
            />
          </Secao>}
          {temTextos && <Secao titulo="Textos da Lia" resumo="Boas-vindas, IA e temas">
            <FormTextos
              boasVindas={texto(geral.get("robo.boas_vindas"))}
              avisoIa={texto(geral.get("robo.aviso_ia"))}
              sugestoes={lista(geral.get("robo.sugestoes"))}
              temas={lista(geral.get("robo.temas_proibidos"))}
            />
          </Secao>}
          {temModelos && temSelecao && <Secao titulo="Provedor e modelo" resumo="Conversa e foto">
            <p className="text-texto-suave">Chaves no servidor</p>
            <ul className="space-y-1 text-legenda">
              {(Object.keys(NOME_PROVEDOR) as ProvedorIA[]).map(p => (
                <li key={p}>{NOME_PROVEDOR[p]} · {chaves[p] ? "configurada" : `falta ${NOME_CHAVE[p]}`}</li>
              ))}
            </ul>
            {tipos.map(t => <FormModeloEscolhido key={t} tipo={t} titulo={t === "conversa" ? "Modelo da conversa" : "Modelo do cadastro por foto"} atual={atual(t)} modelos={escolhiveis} chaves={chaves} />)}
          </Secao>}
          {temModelos && <Secao titulo="Catálogo de modelos" resumo={inteiro(modelos.length)}>
            <p className="text-legenda text-texto-suave">Preços em dólar por milhão de tokens. A cotação e os preços do provedor definem o custo de cada resposta.</p>
            <div className="divide-y divide-borda">
              <Secao titulo="Novo modelo"><FormModelo key={modelos.length} /></Secao>
              {modelos.map(m => (
                <Secao key={m.id} titulo={m.nome} resumo={`${NOME_PROVEDOR[m.provedor]} · ${m.ativo ? "Ativo" : "Inativo"}`}>
                  <p className="text-legenda text-texto-suave">{m.modelo}</p>
                  <FormModelo modelo={m} />
                </Secao>
              ))}
            </div>
          </Secao>}
          <LinkArea href="/admin/configuracoes?grupo=robo" className="mt-1 flex min-h-toque items-center text-sm font-semibold text-laranja-escuro underline">Mais ajustes da Lia</LinkArea>
        </Cartao>
        {painel && <Cartao aria-label="Relatórios da Lia" className="divide-y divide-borda py-0">
          <Secao titulo="Respostas mal avaliadas" resumo={inteiro(painel.avaliacoes.ruins)}>
            <p className="text-texto-suave">{inteiro(painel.avaliacoes.boas)} {painel.avaliacoes.boas === 1 ? "boa" : "boas"} · {inteiro(painel.avaliacoes.ruins)} {painel.avaliacoes.ruins === 1 ? "ruim" : "ruins"}</p>
            {painel.piores.length ? (
              <ul className="divide-y divide-borda">
                {painel.piores.map(p => (
                  <li key={p.mensagem_id} className="space-y-1 py-2">
                    <p className="text-legenda text-texto-suave">{quando(p.quando)} {p.modelo && <span>· {p.modelo}</span>}</p>
                    {p.pergunta && <p><strong>Pergunta</strong> · {p.pergunta}</p>}
                    <p className="whitespace-pre-line"><strong>Resposta</strong> · {p.resposta ?? "Sem resposta"}</p>
                    {p.comentario && <p className="rounded-campo bg-fundo p-2">“{p.comentario}”</p>}
                  </li>
                ))}
              </ul>
            ) : <p>Nenhuma resposta mal avaliada até agora.</p>}
          </Secao>
          <Secao titulo="Buscas sem resultado" resumo={painel.buscas_vazias.length === 30 ? "30 ou mais" : inteiro(painel.buscas_vazias.length)}>
            {painel.buscas_vazias.length ? (
              <ul className="divide-y divide-borda">
                {painel.buscas_vazias.map(b => (
                  <li key={b.id} className="flex flex-wrap items-center gap-2 py-2">
                    <div className="min-w-0 flex-1 basis-36">
                      <p className="font-semibold">
                        {b.termo || "(sem palavra)"} {b.categoria_slug && <span className="font-normal text-texto-suave">em {b.categoria_slug}</span>}
                      </p>
                      <p className="text-legenda text-texto-suave">
                        {inteiro(b.vezes)} {b.vezes === 1 ? "vez" : "vezes"} · {b.regiao ?? "sem região"} · última {quando(b.ultima_em)}
                      </p>
                    </div>
                    <FormResolverBusca id={b.id} termo={b.termo || b.categoria_slug || "Busca sem palavra"} />
                  </li>
                ))}
              </ul>
            ) : <p>Nenhuma busca sem resultado até agora.</p>}
          </Secao>
          <Secao titulo="Gasto por provedor" resumo="Neste mês">
            {porProvedor.size ? [...porProvedor].map(([p,v]) => (
              <div key={p} className="space-y-1">
                <p className="font-semibold text-beringela tabular-nums">{NOME_PROVEDOR[p as ProvedorIA] ?? p} · {reais(v.custo)} · {inteiro(v.respostas)} respostas</p>
                {painel.por_provedor.filter(l => l.provedor === p).map(l => (
                  <div key={l.modelo} className="rounded-campo bg-fundo p-2 tabular-nums">
                    <p>{l.modelo} · <strong>{reais(Number(l.custo))}</strong></p>
                    <p className="text-legenda text-texto-suave">{inteiro(l.respostas)} respostas · Tokens de entrada {inteiro(l.tokens_entrada)} · Saída {inteiro(l.tokens_saida)}</p>
                  </div>
                ))}
              </div>
            )) : <p>Nenhum gasto neste mês ainda.</p>}
          </Secao>
          <Secao titulo="Conversas por dia" resumo="14 dias">
            {dias.length ? <ol className="divide-y divide-borda">
              {dias.map(d => (
                <li key={d.dia} className="space-y-1 py-1 tabular-nums">
                  <div className="flex flex-wrap justify-between gap-x-2">
                    <span>{d.dia.split("-").reverse().slice(0, 2).join("/")} · {inteiro(d.conversas)} {d.conversas === 1 ? "conversa" : "conversas"}</span>
                    <span className="text-legenda text-texto-suave">{inteiro(d.mensagens)} {d.mensagens === 1 ? "mensagem" : "mensagens"} · {reais(Number(d.custo))}</span>
                  </div>
                  <div aria-hidden className="h-1 rounded-full bg-fundo"><div className="h-full rounded-full bg-laranja" style={{width: `${100 * d.conversas / maxConversas}%`}} /></div>
                </li>
              ))}
            </ol> : <p>Nenhuma conversa no período.</p>}
          </Secao>
        </Cartao>}
      </div>
    </div>
  );
}
