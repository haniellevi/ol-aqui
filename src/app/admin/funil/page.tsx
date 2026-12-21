import { NativeSelect } from "@/components/ui/native-select";
import { CampoBusca } from "@/components/busca/campo-busca";
import { LinkArea } from "@/components/admin/link-area";
import { Resumo } from "@/components/ui/summary";
import { Falha, link } from "./falha";
import { Plus } from "lucide-react";
import { exigirTela } from "@/lib/admin/equipe";
import { hojeLocal } from "@/lib/admin/hoje";
import { diasDesde, TOM_ETAPA, type EtapaFunil } from "@/lib/admin/funil";
import { Cartao, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { AgendarRapido, BotaoImportar, EditarEtapas, MudarEtapa } from "./formularios";

export const metadata = { title: "Captação de lojas" };
export const dynamic = "force-dynamic";

type Params = Promise<{ etapa?: string; regiao?: string; q?: string }>;

type Linha = {
  id: string;
  nome_loja: string;
  contato_nome: string | null;
  whatsapp: string | null;
  etapa: string;
  etapa_desde: string;
  proximo_passo: string | null;
  proximo_em: string | null;
  vitrine_id: string | null;
  cidades: { nome: string } | null;
  vitrines_lojas: { slug: string; plano: string; status: string } | null;
};

const um = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? v[0] ?? null : v);
const dataCurta = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

export default async function FunilPage({ searchParams }: { searchParams: Params }) {
  const { supabase } = await exigirTela("funil");
  const sp = await searchParams;
  const busca = String(sp.q ?? "").trim().slice(0, 60).replace(/[%,()*"\\]/g, " ");

  const [etapasR, regioesR] = await Promise.all([
    supabase.from("funil_etapas").select("codigo, nome, tipo, ordem, ativa").order("ordem"),
    supabase.from("microrregioes").select("id, nome").order("nome"),
  ]);
  const filtros = new URLSearchParams();
  if (sp.etapa) filtros.set("etapa", sp.etapa);
  if (sp.regiao) filtros.set("regiao", sp.regiao);
  if (busca) filtros.set("q", busca);
  const repetir = <Falha href={`/admin/funil?${filtros}`}>Não foi possível carregar a captação.</Falha>;
  if (etapasR.error || regioesR.error) return <><Titulo>Captação de lojas</Titulo>{repetir}</>;
  const regioes = regioesR.data ?? [];
  const atual = regioes.find((r) => r.id === sp.regiao);
  const regiao = atual?.id ?? "";
  const etapas = (etapasR.data ?? []) as EtapaFunil[];
  const filtroEtapa = etapas.some((e) => e.codigo === sp.etapa) ? sp.etapa! : "";

  const base = () => {
    let q = supabase.from("funil_lojistas").select("id", { count: "exact", head: true });
    if (regiao) q = q.eq("microrregiao_id", regiao);
    return q;
  };
  let consulta = supabase
    .from("funil_lojistas")
    .select("id, nome_loja, contato_nome, whatsapp, etapa, etapa_desde, proximo_passo, proximo_em, vitrine_id, cidades(nome), vitrines_lojas(slug, plano, status)")
    .order("proximo_em", { ascending: true, nullsFirst: false })
    .order("atualizado_em", { ascending: false })
    .limit(200);
  if (filtroEtapa) consulta = consulta.eq("etapa", filtroEtapa);
  else consulta = consulta.in("etapa", etapas.filter((e) => e.tipo !== "perdido").map((e) => e.codigo));
  if (regiao) consulta = consulta.eq("microrregiao_id", regiao);
  if (busca) consulta = consulta.or(`nome_loja.ilike."%${busca}%",contato_nome.ilike."%${busca}%",whatsapp.ilike."%${busca.replace(/\D/g, "") || "x"}%"`);
  const [{ data, error }, contagens] = await Promise.all([
    consulta,
    Promise.all(etapas.map((e) => base().eq("etapa", e.codigo))),
  ]);
  const semContagem = contagens.some((c) => c.error || c.count == null);
  const porEtapa = new Map(etapas.map((e, i) => [e.codigo, contagens[i].count ?? 0]));
  const emAndamento = etapas.filter((e) => e.tipo !== "perdido").reduce((n, e) => n + (porEtapa.get(e.codigo) ?? 0), 0);
  const opcoes = [
    { codigo: "", nome: "Em andamento", n: emAndamento },
    ...etapas.filter((e) => e.ativa || e.codigo === filtroEtapa || semContagem || porEtapa.get(e.codigo))
      .map((e) => ({ codigo: e.codigo, nome: e.nome, n: porEtapa.get(e.codigo) })),
  ];
  const rotulo = (o: typeof opcoes[number]) => semContagem ? o.nome : `${o.nome} (${o.n})`;
  const filtrado = !!(busca || filtroEtapa || regiao);
  const linhas = ((data ?? []) as unknown as Linha[]).map((l) => ({ ...l, cidades: um(l.cidades), vitrines_lojas: um(l.vitrines_lojas) }));
  const nomeEtapa = new Map(etapas.map((e) => [e.codigo, e]));
  const hoje = hojeLocal();

  return (
    <div className="space-y-2 [overflow-wrap:anywhere] [&_input[type=search]]:mr-2">
      <div className="flex flex-wrap items-center justify-between gap-2 [&>header]:mb-0">
        <Titulo>Captação de lojas</Titulo>
        <Botao href="/admin/funil/novo" tamanho="acao" className="max-w-full px-3" icone={<Plus aria-hidden />}>Novo contato</Botao>
      </div>

      <CampoBusca caminho="/admin/funil" valor={busca} maxLength={60} rotulo="Buscar loja, pessoa ou WhatsApp" placeholder="Loja, pessoa ou WhatsApp">
        <details className="min-w-0 basis-full rounded-campo border border-borda bg-cartao md:basis-80 md:open:basis-full">
          <Resumo className="px-2">Filtros · {rotulo(opcoes.find((o) => o.codigo === filtroEtapa)!)} · {atual?.nome ?? "Todas as regiões"}</Resumo>
          <div className="grid grid-cols-1 items-end gap-2 p-2 text-sm font-semibold sm:grid-cols-[1fr_1fr_auto]">
            <label className="min-w-0">Etapa
              <NativeSelect name="etapa" defaultValue={filtroEtapa} className="mt-1">
                {opcoes.map((o) => <option key={o.codigo} value={o.codigo}>{rotulo(o)}</option>)}
              </NativeSelect>
            </label>
            <label className="min-w-0">Região
              <NativeSelect name="regiao" defaultValue={regiao} className="mt-1">
                <option value="">Todas as regiões</option>
                {regioes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
              </NativeSelect>
            </label>
            <Botao type="submit" tamanho="toque" variante="secundario" className="max-w-full">Aplicar filtros</Botao>
          </div>
        </details>
      </CampoBusca>

      {filtrado && (error || linhas.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-texto-suave">
          {!error && <span>{linhas.length} {linhas.length === 1 ? "contato" : "contatos"}</span>}
          <LinkArea href="/admin/funil" className={link}>Limpar filtros</LinkArea>
        </div>
      )}
      {semContagem && !error && <Falha href={`/admin/funil?${filtros}`}>Contagens por etapa indisponíveis.</Falha>}

      {error ? repetir : !linhas.length ? (
        <Vazio titulo={filtrado ? "Nenhum contato com esses filtros" : "Nenhum contato em andamento"}
          texto={filtrado ? "Tente outro nome, etapa ou região." : "Adicione um contato ou traga as lojas do site."}>
          {filtrado ? <LinkArea href="/admin/funil" className={link}>Ver contatos em andamento</LinkArea> : <BotaoImportar />}
        </Vazio>
      ) : (
        <ul className="divide-y divide-borda rounded-card border border-borda bg-cartao">
          {linhas.map((l) => {
            const e = nomeEtapa.get(l.etapa);
            const dias = diasDesde(l.etapa_desde);
            const atrasado = !!l.proximo_em && l.proximo_em < hoje;
            return (
              <li key={l.id} className="grid grid-cols-1 gap-2 p-2 md:has-[details[open]]:grid-cols-2 @3xs/area:grid-cols-[1fr_auto] @3xs/area:max-md:has-[details[open]]:grid-cols-1">
                <LinkArea href={`/admin/funil/${l.id}`} className="group flex min-h-toque min-w-0 flex-col items-start justify-center gap-1">
                  <h2 className="text-base font-semibold text-beringela group-hover:underline">{l.nome_loja}</h2>
                  <p className="text-legenda text-texto-suave">
                    {[l.contato_nome, l.cidades?.nome, e ? `${e.nome} há ${dias} ${dias === 1 ? "dia" : "dias"}` : null].filter(Boolean).join(" · ")}
                  </p>
                  {(l.proximo_passo || l.proximo_em) && (
                    <p className={`text-sm ${atrasado ? "text-perigo" : "text-beringela"}`}>
                      {l.proximo_em && <span className="font-semibold tabular-nums">{atrasado ? "Atrasado " : l.proximo_em === hoje ? "Hoje " : ""}{dataCurta(l.proximo_em)} · </span>}
                      {l.proximo_passo ?? "Falar com a loja"}
                    </p>
                  )}
                  {l.vitrines_lojas && <Badge variant={TOM_ETAPA[e?.tipo ?? "aberta"]}>Plano {l.vitrines_lojas.plano}{l.vitrines_lojas.status !== "ativa" ? ` · ${l.vitrines_lojas.status}` : ""}</Badge>}
                </LinkArea>
                <details className="min-w-0">
                  <Resumo className="px-2">Ações<span className="sr-only"> de {l.nome_loja}</span></Resumo>
                  <div className="mt-2 grid grid-cols-1 gap-2">
                    <MudarEtapa id={l.id} etapa={l.etapa} etapas={etapas} />
                    {l.whatsapp && <Botao href={`https://wa.me/${l.whatsapp}`} target="_blank" rel="noopener noreferrer" variante="whatsapp" tamanho="acao" className="max-w-full md:max-w-xs">Chamar no WhatsApp</Botao>}
                    {!l.proximo_em && <AgendarRapido id={l.id} />}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
      {linhas.length === 200 && <p className="text-legenda text-texto-suave">Mostrando os 200 primeiros. Use a busca para achar os outros.</p>}

      <Cartao className="grid gap-2 px-2 py-1 @3xs/area:grid-cols-2">
        <details className="min-w-0 open:col-span-full">
          <Resumo className="px-2">Configurar etapas</Resumo>
          <EditarEtapas etapas={etapas} />
        </details>
        {(filtrado || linhas.length > 0) && <details className="min-w-0 open:col-span-full">
          <Resumo className="px-2">Trazer lojas do site</Resumo>
          <div className="space-y-2 p-2">
            <p className="text-sm text-texto-suave">As novas lojas entram automaticamente. Importe aqui as que já existiam.</p>
            <BotaoImportar />
          </div>
        </details>}
      </Cartao>
    </div>
  );
}
