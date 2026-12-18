import { ChevronDown, ChevronRight, SlidersHorizontal } from "lucide-react";
import { NativeSelect } from "@/components/ui/native-select";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Vazio } from "@/components/ui/vazio";
import { redirect } from "next/navigation";
import { Aviso, Titulo, estiloBotaoSec } from "@/components/admin/ui";
import { Botao, classesBotao } from "@/components/ui/botao";
import { ROTULO_ANUNCIO } from "@/components/conta/situacao-anuncios";
import { exigirTela } from "@/lib/admin/equipe";
import { inteiro, quando } from "@/lib/admin/formato";
import { ehUuid, preco } from "@/lib/formato";
import { LINK_ADMIN_ANUNCIOS, LINK_ADMIN_LOJAS, linkAdminAnuncio } from "@/lib/rotas";
import type { MeuAnuncio } from "@/lib/tipos";
import { origemAnuncio } from "./origem";
import { Badge } from "@/components/ui/badge";

export const metadata = { title: "Anúncios" };

const FILTROS = [
  { status: "", nome: "Todos" },
  { status: "ativo", nome: "No ar" },
  { status: "pausado", nome: "Pausados" },
  { status: "rascunho", nome: "Rascunhos" },
  { status: "em_analise", nome: "Em análise" },
  { status: "vendido", nome: "Vendidos" },
  { status: "expirado", nome: "Vencidos" },
  { status: "congelado", nome: "Bloqueados" },
  { status: "excluido", nome: "Lixeira" },
] as const;
const POR_PAGINA = 30;

type Parametros = Record<string, string | string[] | undefined>;
const um = (valor: string | string[] | undefined) => typeof valor === "string" ? valor : "";
type LinhaAnuncio = Pick<MeuAnuncio, "id" | "titulo" | "cidade" | "preco_centavos" | "status" | "atualizado_em"> & {
  vitrines_lojas: { nome: string } | null;
};

function endereco(status: string, busca: string, regiao: string, loja: string, pagina = 1) {
  const q = new URLSearchParams();
  if (status) q.set("status", status);
  if (busca) q.set("q", busca);
  if (regiao) q.set("regiao", regiao);
  if (loja) q.set("loja", loja);
  if (pagina > 1) q.set("pagina", String(pagina));
  return q.size ? `${LINK_ADMIN_ANUNCIOS}?${q}` : LINK_ADMIN_ANUNCIOS;
}

export default async function AnunciosAdminPage({ searchParams }: { searchParams: Promise<Parametros> }) {
  const { supabase } = await exigirTela("anuncios");
  const sp = await searchParams;
  const filtro = FILTROS.find(({ status }) => status === sp.status) ?? FILTROS[0];
  const busca = um(sp.q).trim().slice(0, 100);
  const regiao = ehUuid(um(sp.regiao)) ? um(sp.regiao) : "";
  const loja = ehUuid(um(sp.loja)) ? um(sp.loja) : "";
  const numero = typeof sp.pagina === "string" ? Number(sp.pagina) : 1;
  const pagina = Number.isSafeInteger(numero) && numero > 0 && numero <= 1_000_000 ? numero : 1;
  const inicio = (pagina - 1) * POR_PAGINA;
  let consulta = supabase.from("anuncios")
    .select("id, titulo, cidade, preco_centavos, status, atualizado_em, vitrines_lojas(nome)", { count: "exact" })
    .order("atualizado_em", { ascending: false })
    .order("id");
  if (filtro.status) consulta = consulta.eq("status", filtro.status);
  if (regiao) consulta = consulta.eq("microrregiao_id", regiao);
  if (loja) consulta = consulta.eq("vitrine_id", loja);
  if (busca) {
    if (ehUuid(busca)) consulta = consulta.eq("id", busca);
    else consulta = consulta.filter("titulo", "imatch", busca.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  }
  const [{ data, count, error }, regioes, lojaR] = await Promise.all([
    consulta.range(inicio, inicio + POR_PAGINA - 1),
    supabase.from("microrregioes").select("id, nome").order("nome"),
    loja ? supabase.from("vitrines_lojas").select("nome").eq("id", loja).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (pagina > 1 && (error?.code === "PGRST103" || (!error && !data?.length))) {
    redirect(endereco(filtro.status, busca, regiao, loja));
  }
  const anuncios = (data ?? []) as unknown as LinhaAnuncio[];
  const total = count ?? 0;
  const paginas = Math.ceil(total / POR_PAGINA);
  const selecionados = [
    filtro.status && filtro.nome,
    regiao && (regioes.data?.find(r => r.id === regiao)?.nome ?? "Região selecionada"),
  ].filter(Boolean);
  const filtrado = !!(busca || selecionados.length || loja);
  const origem = origemAnuncio(endereco(filtro.status, busca, regiao, loja, pagina));

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <Titulo>Anúncios</Titulo>
        {!error && <p className="mb-2 text-sm text-texto-suave tabular-nums">{inteiro(total)} {total === 1 ? "anúncio" : "anúncios"}</p>}
      </div>
      <div className="mb-2 space-y-2 [overflow-wrap:anywhere] max-[19rem]:[&_input]:placeholder:text-transparent max-[19rem]:[&_label[for]]:not-sr-only">
        <CampoBusca caminho={LINK_ADMIN_ANUNCIOS} valor={busca} maxLength={100}
          rotulo="Buscar anúncio por título ou código" placeholder="Título ou código" camposOcultos={loja ? { loja } : {}}>
          <details className="group min-w-0 open:w-full">
            <summary className="flex min-h-toque cursor-pointer list-none items-center gap-1 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden">
              <SlidersHorizontal aria-hidden className="size-4 shrink-0" />
              Filtros{selecionados.length > 0 && ` (${selecionados.length})`}
              <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
            </summary>
            <div className="grid items-end gap-2 min-[19rem]:grid-cols-2 md:grid-cols-3">
              <label className="min-w-0 text-sm font-semibold">
                Situação
                <NativeSelect name="status" defaultValue={filtro.status} className="mt-1 [&_select]:pr-8 [&_select]:pl-2">
                  {FILTROS.map(({ status, nome }) => <option key={status} value={status}>{nome}</option>)}
                </NativeSelect>
              </label>
              <label className="min-w-0 text-sm font-semibold">
                Região
                <NativeSelect name="regiao" defaultValue={regiao} className="mt-1 [&_select]:pr-8 [&_select]:pl-2">
                  <option value="">Todas</option>
                  {regioes.data?.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
                  {regiao && !regioes.data?.some((item) => item.id === regiao) && <option value={regiao}>Região selecionada</option>}
                </NativeSelect>
              </label>
              <Botao type="submit" variante="secundario" tamanho="toque" className="px-2">Aplicar filtros</Botao>
            </div>
          </details>
        </CampoBusca>
        {regioes.error && <p role="alert" className="text-legenda text-perigo">Não foi possível carregar as regiões. Tente buscar de novo.</p>}
        {loja && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <a href={`${LINK_ADMIN_LOJAS}/${loja}`} className="inline-flex min-h-toque min-w-toque items-center font-semibold underline">{lojaR.data?.nome ?? "Loja selecionada"}</a>
            <a href={endereco(filtro.status, busca, regiao, "")} className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Remover filtro de loja</a>
          </div>
        )}
        {(busca || selecionados.length > 0) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            {selecionados.length > 0 && <p className="text-texto-suave">{selecionados.join(" · ")}</p>}
            <a href={endereco("", "", "", loja)} className={classesBotao("texto", false, "px-1 text-sm", "toque")}>{selecionados.length ? "Limpar filtros" : "Limpar busca"}</a>
          </div>
        )}
      </div>

      <section aria-labelledby="titulo-lista-anuncios" className="@container/lista">
        <h2 id="titulo-lista-anuncios" className="sr-only">Lista de anúncios</h2>
        {error ? (
          <Aviso tipo="erro">Não foi possível carregar os anúncios. <a href={endereco(filtro.status, busca, regiao, loja, pagina)} className={estiloBotaoSec}>Tentar de novo</a></Aviso>
        ) : anuncios.length === 0 ? (
          <Vazio titulo={busca || regiao || loja ? "Nenhum anúncio com estes filtros" : filtro.status ? "Nenhum anúncio nesta situação" : "Nenhum anúncio cadastrado"}>
            <a href={filtrado ? LINK_ADMIN_ANUNCIOS : "/admin"} className={estiloBotaoSec}>{filtrado ? "Ver todos os anúncios" : "Voltar ao painel"}</a>
          </Vazio>
        ) : (
          <ul className="divide-y divide-borda rounded-card border border-borda bg-cartao">
            {anuncios.map((anuncio) => {
              const situacao = ROTULO_ANUNCIO[anuncio.status];
              const titulo = anuncio.titulo?.trim() || "Anúncio sem título";
              return (
                <li key={anuncio.id} className="py-1">
                  <a href={linkAdminAnuncio(anuncio.id) + origem}
                    className="grid min-h-toque items-center gap-x-1 rounded-campo py-1 pr-2 pl-3 [overflow-wrap:anywhere] hover:bg-fundo @3xs/lista:grid-cols-[minmax(0,1fr)_auto_auto]">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-1">
                        <h3 className="text-base font-semibold text-beringela">{titulo}</h3>
                        <Badge variant={situacao.cor}>{situacao.texto}</Badge>
                      </div>
                      <p className="text-legenda text-texto-suave">{[anuncio.vitrines_lojas?.nome, anuncio.cidade].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 @3xs/lista:max-w-40 @3xs/lista:flex-col @3xs/lista:items-end @3xs/lista:text-right">
                      <span className="text-lg font-bold text-beringela tabular-nums">{preco(anuncio.preco_centavos)}</span>
                      <time dateTime={anuncio.atualizado_em} className="text-legenda text-texto-suave tabular-nums"><span className="sr-only">Atualizado em </span>{quando(anuncio.atualizado_em)}</time>
                    </div>
                    <span className="sr-only">Gerenciar anúncio</span>
                    <ChevronRight aria-hidden className="hidden size-4 text-texto-suave @3xs/lista:block" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!error && paginas > 1 && (
        <nav aria-label="Páginas de anúncios" className="mt-2 flex flex-wrap items-center justify-center gap-2">
          {pagina > 1 && <a href={endereco(filtro.status, busca, regiao, loja, pagina - 1)} className={estiloBotaoSec}>Anterior</a>}
          <p className="text-sm text-texto-suave">Página {inteiro(pagina)} de {inteiro(paginas)}</p>
          {pagina < paginas && <a href={endereco(filtro.status, busca, regiao, loja, pagina + 1)} className={estiloBotaoSec}>Próxima</a>}
        </nav>
      )}
    </>
  );
}
