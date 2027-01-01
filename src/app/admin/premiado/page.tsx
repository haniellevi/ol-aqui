import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { LinhaAjuste, type Config } from "@/app/admin/configuracoes/linha-ajuste";
import { ItemRevisao, listaRevisao } from "@/app/admin/moderacao/item-revisao";
import { LinkArea } from "@/components/admin/link-area";
import { Aviso, Cartao, estiloBotaoSec, Numero, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { NativeSelect } from "@/components/ui/native-select";
import { Vazio } from "@/components/ui/vazio";
import { exigirAdmin } from "@/lib/admin/auth";
import { CATALOGO } from "@/lib/admin/config";
import { inteiro, quando } from "@/lib/admin/formato";
import { ehUuid } from "@/lib/formato";
import {
  ESTADO_INDICACAO, MOTIVO_INDICACAO, NOME_ACAO, NOME_FALHA_PREMIADO, NOME_SUSPEITA, NUMEROS_DO_PERIODO, NUMEROS_PERTO_DO_FIM,
  PAGINA_PUBLICA_PRONTA, SITUACAO_INDICACAO,
} from "@/lib/premiado/regras";
import { FormDecisao, FormLigar, FormPremio } from "./formularios";

export const metadata = { title: "Mercado Premiado" };

const ABAS = [
  { id: "periodo", nome: "Período" },
  { id: "suspeitos", nome: "Suspeitos" },
  { id: "regras", nome: "Regras" },
] as const;
type Aba = (typeof ABAS)[number]["id"];
type Db = Awaited<ReturnType<typeof exigirAdmin>>["supabase"];
type Regiao = { id: string; nome: string };
type Endereco = { aba: Aba; situacao?: string; regiao?: string; edicao?: string; pagina?: number; falhas?: number };

type Resumo = {
  edicao: {
    id: string | null; sabado: string; fecha_em: string; aberta: boolean;
    premio_titulo: string | null; premio_texto: string | null; premio_foto_url: string | null;
    loja: { id: string; nome: string; slug: string; ativa: boolean } | null;
  };
  participantes: number; numeros: number; em_analise: number; ocupados: number; cliques: number; confirmados: number;
  por_participante: number | null;
  por_acao: { acao: string; numeros: number; pessoas: number }[];
  periodos: { id: string; sabado: string }[];
};
type Indicacao = {
  id: string; estado: string; motivo: string | null; suspeitas: string[]; indicador: string | null; indicado: string | null;
  numeros_indicador: number; numeros_indicado: number; aberta: boolean; criado_em: string; confirmado_em: string | null;
  decidido_em: string | null; decidido_por: string | null;
};

const POR_PAGINA = 30;
const SEM_CONTA = "Conta apagada";
const navegacao = "flex flex-wrap gap-2 md:max-w-xl";
const atalho = "inline-flex min-h-toque min-w-toque max-w-full flex-auto items-center justify-center rounded-campo border border-borda bg-cartao px-2 py-1 text-center text-sm font-semibold text-beringela aria-[current=page]:border-laranja-escuro aria-[current=page]:bg-selecao";
const link = "inline-flex min-h-toque min-w-toque items-center text-sm font-semibold text-laranja-escuro underline";
const diaDaSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Fortaleza" });
const dia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Fortaleza" });

/** O período fecha quando o sábado começa: para a pessoa, é o fim da sexta. */
const ultimoDia = (fecha: string) => new Date(Date.parse(fecha) - 60_000);
const fechamento = (sabado: string) => `${sabado}T00:00:00-03:00`;
const numeros = (n: number) => `${inteiro(n)} ${n === 1 ? "número" : "números"}`;

function endereco({ aba, situacao, regiao, edicao, pagina, falhas }: Endereco) {
  const q = new URLSearchParams({ aba });
  if (situacao && situacao !== SITUACAO_INDICACAO[0].id) q.set("situacao", situacao);
  if (regiao) q.set("regiao", regiao);
  if (edicao) q.set("edicao", edicao);
  if (pagina && pagina > 1) q.set("pagina", String(pagina));
  if (falhas && falhas > 1) q.set("falhas", String(falhas));
  return `/admin/premiado?${q}`;
}

function numeroDaPagina(valor: unknown) {
  const n = typeof valor === "string" ? Number(valor) : 1;
  return Number.isSafeInteger(n) && n > 0 && n <= 100000 ? n : 1;
}

function Falha({ href, children }: { href: string; children: ReactNode }) {
  return <Aviso tipo="erro">{children} <LinkArea className={link} href={href}>Tentar novamente</LinkArea></Aviso>;
}

/** Filtro por endereço (GET): funciona sem JavaScript e o link pode ser guardado. */
function Filtro({ aba, children }: { aba: Aba; children: ReactNode }) {
  return (
    <form action="/admin/premiado" method="get" aria-label="Filtros" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="aba" value={aba} />
      {children}
      <Botao type="submit" variante="secundario" tamanho="toque">Ver</Botao>
    </form>
  );
}

function Escolha({ rotulo, name, valor, opcoes }: { rotulo: string; name: string; valor: string; opcoes: { id: string; nome: string }[] }) {
  return (
    <label className="min-w-0 flex-1 basis-32 text-sm font-semibold text-beringela md:max-w-xs">
      {rotulo}
      <NativeSelect key={valor} name={name} defaultValue={valor} className="mt-1">
        {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </NativeSelect>
    </label>
  );
}

function Paginas({ nome, pagina, total, href }: { nome: string; pagina: number; total: number; href: (n: number) => string }) {
  const paginas = Math.ceil(total / POR_PAGINA);
  if (paginas <= 1) return null;
  return (
    <nav aria-label={nome} className="flex flex-wrap items-center justify-center gap-2">
      {pagina > 1 && <LinkArea href={href(pagina - 1)} className={estiloBotaoSec}>Anterior</LinkArea>}
      <p className="text-sm text-texto-suave tabular-nums">{`Página ${inteiro(pagina)} de ${inteiro(paginas)}`}</p>
      {pagina < paginas && <LinkArea href={href(pagina + 1)} className={estiloBotaoSec}>Próxima</LinkArea>}
    </nav>
  );
}

export default async function PremiadoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase } = await exigirAdmin();
  const sp = await searchParams;
  const aba: Aba = ABAS.find((a) => a.id === sp.aba)?.id ?? "periodo";
  let consulta = supabase.from("configuracoes").select("id, chave, microrregiao_id, valor, descricao, publico, atualizado_em").eq("grupo", "premiado");
  if (aba !== "regras") consulta = consulta.eq("chave", "premiado.ligado");
  const [locais, ajustes] = await Promise.all([
    supabase.from("microrregioes").select("id, nome").order("nome"),
    consulta.order("chave"),
  ]);
  const regioes = (locais.data ?? []) as Regiao[];
  const configs = (ajustes.data ?? []) as Config[];
  const chaveLigado = configs.filter((c) => c.chave === "premiado.ligado");
  const ligadoEm = (id: string) => (chaveLigado.find((c) => c.microrregiao_id === id) ?? chaveLigado.find((c) => c.microrregiao_id === null))?.valor === true;
  const pedida = regioes.find((r) => r.id === sp.regiao);
  // Sem região no endereço, abre a que tem o programa ligado.
  const regiao = pedida ?? regioes.find((r) => ligadoEm(r.id)) ?? regioes[0];
  const erro = locais.error || ajustes.error;

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <Titulo>Mercado Premiado</Titulo>
      <nav aria-label="Seções do Mercado Premiado" className={navegacao}>
        {ABAS.map((a) => (
          <LinkArea key={a.id} href={endereco({ aba: a.id, regiao: pedida?.id })} aria-current={a.id === aba ? "page" : undefined} className={atalho}>{a.nome}</LinkArea>
        ))}
      </nav>
      {erro ? <Falha href={endereco({ aba })}>Não foi possível consultar as regiões e os ajustes.</Falha>
        : aba === "suspeitos" ? <AbaSuspeitos supabase={supabase} regioes={regioes} regiao={pedida} sp={sp} />
        : !regiao ? <Vazio titulo="Nenhuma região cadastrada"><LinkArea href="/admin/regioes" className={estiloBotaoSec}>Cadastrar região</LinkArea></Vazio>
        : aba === "periodo" ? <AbaPeriodo supabase={supabase} regioes={regioes} regiao={regiao} ligado={ligadoEm(regiao.id)} edicao={typeof sp.edicao === "string" && ehUuid(sp.edicao) ? sp.edicao : null} />
        : <AbaRegras regioes={regioes} regiao={regiao} ligado={ligadoEm(regiao.id)} configs={configs} />}
    </div>
  );
}

const SeloLigado = ({ ligado, regiao }: { ligado: boolean; regiao: string }) =>
  <Badge variant={ligado ? "success" : "outline"} className="h-auto max-w-full whitespace-normal">{`${ligado ? "Ligado" : "Desligado"} em ${regiao}`}</Badge>;

// ---------------------------------------------------------------------------
// Período: fechamento, prêmio e números
// ---------------------------------------------------------------------------
async function AbaPeriodo({ supabase, regioes, regiao, ligado, edicao }: {
  supabase: Db; regioes: Regiao[]; regiao: Regiao; ligado: boolean; edicao: string | null;
}) {
  const { data, error } = await supabase.rpc("admin_premiado_resumo", { p_regiao: regiao.id, p_edicao: edicao });
  // Período de outra região (trocou só a região no filtro): volta ao atual.
  if (edicao && error?.code === "P0002") redirect(endereco({ aba: "periodo", regiao: regiao.id }));
  const r = data as Resumo | null;
  const e = r?.edicao;
  const agora = Date.now();
  const anteriores = (r?.periodos ?? []).filter((p) => p.id === edicao || Date.parse(fechamento(p.sabado)) <= agora);
  const filtro = (
    <Filtro aba="periodo">
      <Escolha rotulo="Região" name="regiao" valor={regiao.id} opcoes={regioes} />
      <Escolha rotulo="Período" name="edicao" valor={edicao ?? ""} opcoes={[
        { id: "", nome: "Período atual" },
        ...anteriores.map((p) => ({ id: p.id, nome: `Até ${dia.format(ultimoDia(fechamento(p.sabado)))}` })),
      ]} />
    </Filtro>
  );
  if (error || !r || !e) return <>{filtro}<Falha href={endereco({ aba: "periodo", regiao: regiao.id })}>Não foi possível consultar este período.</Falha></>;

  const livres = NUMEROS_DO_PERIODO - r.ocupados;
  const ultimo = ultimoDia(e.fecha_em);
  return <>
    {filtro}
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <SeloLigado ligado={ligado} regiao={regiao.nome} />
      <p className="text-sm text-beringela">{e.aberta
        ? `Aberto até ${diaDaSemana.format(ultimo)}, às 23h59.`
        : `Este período já fechou, em ${dia.format(ultimo)}.`}</p>
    </div>

    {livres <= 0 ? <Aviso tipo="erro">{`Acabaram os números deste período: os ${inteiro(NUMEROS_DO_PERIODO)} já saíram.${e.aberta ? " Ninguém ganha número novo até o próximo período." : ""}`}</Aviso>
      : e.aberta && r.ocupados >= NUMEROS_PERTO_DO_FIM && <Aviso tipo="erro">{`Os números estão acabando: restam ${inteiro(livres)} de ${inteiro(NUMEROS_DO_PERIODO)}. Quando acabarem, ninguém ganha número novo até o próximo período.`}</Aviso>}

    <Cartao aria-labelledby="premio">
      <h2 id="premio" className="text-base font-semibold text-beringela">Prêmio</h2>
      {e.premio_titulo ? (
        <div className="mt-1 flex items-start gap-3">
          {e.premio_foto_url && (
            // eslint-disable-next-line @next/next/no-img-element -- foto escolhida pelo administrador, de qualquer endereço
            <img src={e.premio_foto_url} alt={`Foto de ${e.premio_titulo}`} className="aspect-4/3 w-24 shrink-0 rounded-campo object-cover" />
          )}
          <div className="min-w-0 flex-1 text-sm text-texto-suave">
            <p className="text-base font-semibold text-beringela">{e.premio_titulo}</p>
            {e.premio_texto && <p>{e.premio_texto}</p>}
            {e.loja && <p>{`Loja: ${e.loja.nome}`}{!e.loja.ativa && <Badge variant="warning" className="ml-1">Loja fora do ar</Badge>}</p>}
          </div>
        </div>
      ) : <p className="mt-1 text-sm text-texto-suave">Nenhum prêmio cadastrado para este período.</p>}
      {e.aberta && <EditarPremio supabase={supabase} regiao={regiao} edicao={e} />}
    </Cartao>

    <section aria-labelledby="numeros">
      <h2 id="numeros" className="mb-1 text-base font-semibold text-beringela">Números do período</h2>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Numero rotulo="Pessoas participando" valor={inteiro(r.participantes)} />
        <Numero rotulo="Números entregues" valor={inteiro(r.numeros)} detalhe={r.em_analise > 0 && `${inteiro(r.em_analise)} em análise`} />
        <Numero rotulo="Toques em links de indicação" valor={inteiro(r.cliques)} />
        <Numero rotulo="Amigos confirmados" valor={inteiro(r.confirmados)} />
        <div className="col-span-full">
          <Numero rotulo="Amigos confirmados por participante" valor={r.por_participante === null ? "—" : Number(r.por_participante).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}
            detalhe="Acima de 1, o programa cresce sozinho. Abaixo de 1, ele ajuda, mas depende de divulgação." />
        </div>
      </div>
    </section>

    {r.por_acao.length > 0 && <Cartao aria-labelledby="origem">
      <h2 id="origem" className="text-base font-semibold text-beringela">De onde vieram os números</h2>
      <ul className="divide-y divide-borda">
        {r.por_acao.map((a) => (
          <li key={a.acao} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2 text-sm">
            <span className="min-w-0 text-beringela">{NOME_ACAO[a.acao as keyof typeof NOME_ACAO] ?? "Outra ação"}</span>
            <span className="text-texto-suave tabular-nums">{`${numeros(a.numeros)} · ${inteiro(a.pessoas)} ${a.pessoas === 1 ? "pessoa" : "pessoas"}`}</span>
          </li>
        ))}
      </ul>
    </Cartao>}
  </>;
}

async function EditarPremio({ supabase, regiao, edicao: e }: { supabase: Db; regiao: Regiao; edicao: Resumo["edicao"] }) {
  const { data, count, error } = await supabase.from("vitrines_lojas").select("id, nome, cidade", { count: "exact" })
    .eq("microrregiao_id", regiao.id).eq("status", "ativa").order("nome").limit(1000);
  const ativas = (data ?? []) as { id: string; nome: string; cidade: string | null }[];
  const opcoes = [{ valor: "", nome: "Nenhuma loja" }, ...ativas.map((l) => ({ valor: l.id, nome: l.nome, detalhe: l.cidade ?? undefined }))];
  // A loja escolhida pode ter saído do ar: continua na lista para não sumir do prêmio ao salvar outra coisa.
  if (e.loja && !ativas.some((l) => l.id === e.loja!.id)) opcoes.push({ valor: e.loja.id, nome: e.loja.nome, detalhe: e.loja.ativa ? undefined : "Loja fora do ar" });
  const aviso = error ? "Não foi possível abrir a lista de lojas. O resto pode ser salvo."
    : (count ?? 0) > ativas.length ? `Mostrando as primeiras ${inteiro(ativas.length)} de ${inteiro(count)} lojas.` : undefined;
  return <FormPremio key={`${regiao.id}:${e.sabado}`} regiao={regiao.id} sabado={e.sabado} lojas={opcoes} avisoLojas={aviso}
    premio={{ titulo: e.premio_titulo, texto: e.premio_texto, foto: e.premio_foto_url, loja: e.loja?.id ?? null }} />;
}

// ---------------------------------------------------------------------------
// Suspeitos: indicações para decidir e números que não saíram
// ---------------------------------------------------------------------------
async function AbaSuspeitos({ supabase, regioes, regiao, sp }: {
  supabase: Db; regioes: Regiao[]; regiao?: Regiao; sp: Record<string, string | string[] | undefined>;
}) {
  const situacao = SITUACAO_INDICACAO.find((s) => s.id === sp.situacao)?.id ?? SITUACAO_INDICACAO[0].id;
  const pagina = numeroDaPagina(sp.pagina);
  const falhas = numeroDaPagina(sp.falhas);
  const aqui = (mais: Partial<Endereco>) => endereco({ aba: "suspeitos", situacao, regiao: regiao?.id, pagina, falhas, ...mais });
  const [lista, perdas] = await Promise.all([
    supabase.rpc("admin_premiado_indicacoes", { p_regiao: regiao?.id ?? null, p_estado: situacao === "todas" ? null : situacao, p_pagina: pagina }),
    supabase.from("premiado_falhas").select("id, usuario_id, acao, criado_em", { count: "exact" })
      .order("criado_em", { ascending: false }).order("id", { ascending: false }).range((falhas - 1) * POR_PAGINA, falhas * POR_PAGINA - 1),
  ]);
  const dados = lista.data as { total: number; itens: Indicacao[] } | null;
  if (pagina > 1 && dados && !dados.itens.length) redirect(aqui({ pagina: 1 }));
  // Página depois da última: o banco responde com erro em vez de lista vazia.
  if (falhas > 1 && (perdas.error || !perdas.data?.length)) redirect(aqui({ falhas: 1 }));
  const filtrado = situacao !== "todas" || regiao;

  return <>
    <Filtro aba="suspeitos">
      <Escolha rotulo="Região" name="regiao" valor={regiao?.id ?? ""} opcoes={[{ id: "", nome: "Todas as regiões" }, ...regioes]} />
      <Escolha rotulo="Situação" name="situacao" valor={situacao} opcoes={SITUACAO_INDICACAO} />
    </Filtro>
    <p className="max-w-[70ch] text-sm text-texto-suave">
      Suspeita não é prova. A internet do celular é dividida: duas pessoas honestas podem aparecer com a mesma internet.
    </p>
    {lista.error || !dados ? <Falha href={aqui({})}>Não foi possível consultar as indicações.</Falha>
      : !dados.itens.length ? (
        <Vazio titulo={situacao === "para_decidir" ? "Nenhuma indicação esperando decisão" : "Nenhuma indicação encontrada"}>
          {filtrado
            ? <LinkArea href={endereco({ aba: "suspeitos", situacao: "todas" })} className={estiloBotaoSec}>Ver todas as indicações</LinkArea>
            : <LinkArea href={endereco({ aba: "periodo" })} className={estiloBotaoSec}>Ver o período</LinkArea>}
        </Vazio>
      ) : <>
        <p role="status" className="text-sm text-texto-suave tabular-nums">{`${inteiro(dados.total)} ${dados.total === 1 ? "indicação" : "indicações"}`}</p>
        <ul aria-label="Indicações" className={listaRevisao}>{dados.itens.map((i) => <ItemIndicacao key={i.id} i={i} />)}</ul>
        <Paginas nome="Páginas de indicações" pagina={pagina} total={dados.total} href={(n) => aqui({ pagina: n })} />
      </>}
    {perdas.error ? <Falha href={aqui({})}>Não foi possível consultar os números que não saíram.</Falha>
      : (perdas.data?.length ?? 0) > 0 && <Falhas supabase={supabase} itens={perdas.data as LinhaFalha[]} total={perdas.count ?? 0} pagina={falhas} href={(n) => `${aqui({ falhas: n })}#falhas`} />}
  </>;
}

function ItemIndicacao({ i }: { i: Indicacao }) {
  const nomes = `${i.indicador ?? SEM_CONTA} indicou ${i.indicado ?? SEM_CONTA}`;
  const razoes = [
    ...i.suspeitas.map((s) => NOME_SUSPEITA[s] ?? "Outro sinal de conta repetida"),
    ...(i.motivo ? [MOTIVO_INDICACAO[i.motivo] ?? `Motivo escrito no painel: ${i.motivo}`] : []),
  ];
  const decidida = i.estado === "valendo" || i.estado === "recusada";
  return (
    <ItemRevisao tipo="indicação" titulo={nomes} abrir={i.aberta ? undefined : "Ver"} resumo={<>
      <span>{ESTADO_INDICACAO[i.estado] ?? "Situação desconhecida"} · <time dateTime={i.criado_em}>{quando(i.criado_em)}</time></span>
      {razoes.map((r) => <span key={r} className="text-beringela">{r}</span>)}
    </>}>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
        <dt className="text-texto-suave">Quem indicou</dt><dd className="text-beringela tabular-nums">{numeros(i.numeros_indicador)}</dd>
        <dt className="text-texto-suave">O amigo</dt><dd className="text-beringela tabular-nums">{numeros(i.numeros_indicado)}</dd>
        <dt className="text-texto-suave">WhatsApp</dt><dd className="text-beringela tabular-nums">{i.confirmado_em ? `Confirmado em ${quando(i.confirmado_em)}` : "Ainda não confirmado"}</dd>
        {i.decidido_em && <><dt className="text-texto-suave">Decisão</dt><dd className="text-beringela tabular-nums">{`${i.decidido_por ?? SEM_CONTA}, ${quando(i.decidido_em)}`}</dd></>}
      </dl>
      {i.estado === "valendo" && i.numeros_indicador === 0 && <p className="text-sm text-texto-suave">
        Quem indicou ficou sem número. Acontece quando a pessoa já chegou ao máximo do período ou o programa estava desligado na região dela.
      </p>}
      {i.estado === "aguardando_whatsapp" && i.aberta && <p className="text-sm text-texto-suave">Dá para aprovar depois que o amigo confirmar o WhatsApp.</p>}
      {i.aberta ? <FormDecisao id={i.id} nomes={nomes} podeAprovar={i.estado !== "aguardando_whatsapp"} />
        : !decidida && <p className="text-sm text-texto-suave">Este período já fechou. Os números desta indicação não valem.</p>}
    </ItemRevisao>
  );
}

type LinhaFalha = { id: number; usuario_id: string | null; acao: string; criado_em: string };

async function Falhas({ supabase, itens, total, pagina, href }: { supabase: Db; itens: LinhaFalha[]; total: number; pagina: number; href: (n: number) => string }) {
  const ids = Array.from(new Set(itens.flatMap((f) => f.usuario_id ?? [])));
  const { data, error } = ids.length ? await supabase.from("perfis").select("id, nome").in("id", ids) : { data: [], error: null };
  const nomes = new Map(((data ?? []) as { id: string; nome: string | null }[]).map((p) => [p.id, p.nome?.trim() || "Sem nome"]));
  return (
    <section id="falhas" aria-labelledby="titulo-falhas" className="scroll-mt-3 space-y-2">
      <div>
        <h2 id="titulo-falhas" className="text-base font-semibold text-beringela">Números que não saíram</h2>
        <p className="max-w-[70ch] text-sm text-texto-suave">A ação da pessoa deu certo, mas o sistema falhou na hora de mexer nos números.</p>
      </div>
      <Cartao className="py-0">
        <ul className="divide-y divide-borda">
          {itens.map((f) => {
            const nome = f.usuario_id ? nomes.get(f.usuario_id) : undefined;
            return (
              <li key={f.id} className="py-2 text-sm">
                {nome && f.usuario_id
                  ? <Link href={`/admin/usuarios/${f.usuario_id}`} prefetch={false} className={link}>{nome}</Link>
                  : <p className="font-semibold text-beringela">{error && f.usuario_id ? "Nome indisponível" : SEM_CONTA}</p>}
                <p className="text-beringela">{NOME_FALHA_PREMIADO[f.acao] ?? "Os números não mudaram como deviam."}</p>
                <p className="text-legenda text-texto-suave tabular-nums">{quando(f.criado_em)}</p>
              </li>
            );
          })}
        </ul>
      </Cartao>
      <Paginas nome="Páginas de números que não saíram" pagina={pagina} total={total} href={href} />
    </section>
  );
}

// ---------------------------------------------------------------------------
// Regras: ligar e desligar por região, e os ajustes "premiado.*"
// ---------------------------------------------------------------------------
function AbaRegras({ regioes, regiao, ligado, configs }: { regioes: Regiao[]; regiao: Regiao; ligado: boolean; configs: Config[] }) {
  const ordem = Object.keys(CATALOGO);
  const gerais = configs.filter((c) => c.microrregiao_id === null && c.chave !== "premiado.ligado")
    .sort((a, b) => ordem.indexOf(a.chave) - ordem.indexOf(b.chave));
  const excecao = configs.find((c) => c.chave === "premiado.ligado" && c.microrregiao_id === regiao.id);
  return <>
    <Filtro aba="regras"><Escolha rotulo="Região" name="regiao" valor={regiao.id} opcoes={regioes} /></Filtro>
    <Cartao aria-label="Ligar ou desligar" className="space-y-2">
      <SeloLigado ligado={ligado} regiao={regiao.nome} />
      <FormLigar key={regiao.id} regiao={regiao} ligado={ligado} pronta={PAGINA_PUBLICA_PRONTA} excecao={excecao && { id: excecao.id, versao: excecao.atualizado_em }} />
    </Cartao>
    <section aria-labelledby="ajustes">
      <h2 id="ajustes" className="text-base font-semibold text-beringela">Regras</h2>
      <p className="mb-1 text-sm text-texto-suave">Valem para todas as regiões, menos onde houver exceção.</p>
      <Cartao className="divide-y divide-borda py-0 @max-3xs/area:px-2">
        {gerais.map((c) => <LinhaAjuste key={c.id} config={c} regioes={regioes} excecoes={configs.filter((x) => x.chave === c.chave && x.microrregiao_id !== null)} />)}
      </Cartao>
    </section>
  </>;
}
