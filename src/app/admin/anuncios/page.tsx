import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { NativeSelect } from "@/components/ui/native-select";
import Link from "next/link";
import { Vazio } from "@/components/ui/vazio";
import { redirect } from "next/navigation";
import { Aviso, Titulo, estiloBotaoSec } from "@/components/admin/ui";
import { classesCampo } from "@/components/ui/input";
import { Botao, classesBotao } from "@/components/ui/botao";
import { ROTULO_ANUNCIO } from "@/components/conta/situacao-anuncios";
import { classesChip } from "@/components/ui/chip";
import { exigirTela } from "@/lib/admin/equipe";
import { inteiro, quando } from "@/lib/admin/formato";
import { ehUuid, preco } from "@/lib/formato";
import { LINK_ADMIN_ANUNCIOS, linkAdminAnuncio } from "@/lib/rotas";
import type { MeuAnuncio } from "@/lib/tipos";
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

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <Titulo>Anúncios</Titulo>
        {!error && <p className="mb-2 text-sm text-texto-suave tabular-nums">{inteiro(total)} {total === 1 ? "anúncio" : "anúncios"}</p>}
      </div>
      <form method="get" action={LINK_ADMIN_ANUNCIOS} className="mb-2 grid items-center gap-2 min-[19rem]:grid-cols-[minmax(0,1fr)_auto]">
        {filtro.status && <input type="hidden" name="status" value={filtro.status} />}
        {loja && <input type="hidden" name="loja" value={loja} />}
        <input type="search" name="q" aria-label="Buscar anúncio por título ou código" placeholder="Título ou código" defaultValue={busca}
          maxLength={100} className={`${classesCampo} h-controle`} />
        <Botao type="submit" tamanho="acao">Buscar</Botao>
        <div className="col-span-full grid min-w-0 gap-2 min-[19rem]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <NativeSelect name="regiao" aria-label="Região" defaultValue={regiao} className="[&_select]:pr-8 [&_select]:pl-2">
            <option value="">Todas as regiões</option>
            {regioes.data?.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
            {regiao && !regioes.data?.some((item) => item.id === regiao) && <option value={regiao}>Região selecionada</option>}
          </NativeSelect>
          <details className="group contents [&::details-content]:col-span-full">
            <summary className={classesBotao("secundario", false, "w-full cursor-pointer list-none justify-between gap-1 px-2 text-sm [&::-webkit-details-marker]:hidden", "toque")}>
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="text-legenda font-normal text-texto-suave">Situação · </span>{filtro.nome}
              </span>
              <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
            </summary>
            <nav aria-label="Filtrar anúncios por situação" className="col-span-full flex flex-wrap gap-2">
              {FILTROS.map(({ status, nome }) => {
                const atual = filtro.status === status;
                return <a key={status} href={endereco(status, busca, regiao, loja)} aria-current={atual ? "true" : undefined}
                  className={classesChip(atual, "", "toque")}>
                  {atual && <Check aria-hidden className="size-4 shrink-0" />}{nome}
                </a>;
              })}
            </nav>
          </details>
        </div>
        {regioes.error && <p role="alert" className="col-span-full text-legenda text-perigo">Não foi possível carregar as regiões. Tente buscar de novo.</p>}
        {loja && (
          <div className="col-span-full flex flex-wrap items-center justify-between gap-2 text-sm [overflow-wrap:anywhere]">
            <Link href={`/admin/lojas/${loja}`} prefetch={false} className="inline-flex min-h-toque min-w-toque items-center font-semibold underline">{lojaR.data?.nome ?? "Loja selecionada"}</Link>
            <a href={endereco(filtro.status, busca, regiao, "")} className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Remover filtro de loja</a>
          </div>
        )}
        {(busca || regiao) && <a href={endereco(filtro.status, "", "", loja)} className={classesBotao("texto", false, "col-span-full justify-self-start px-1 text-sm", "toque")}>Limpar busca e região</a>}
      </form>

      <section aria-labelledby="titulo-lista-anuncios" className="@container/lista">
        <h2 id="titulo-lista-anuncios" className="sr-only">Lista de anúncios</h2>
        {error ? (
          <Aviso tipo="erro">Não foi possível carregar os anúncios. <a href={endereco(filtro.status, busca, regiao, loja)} className={estiloBotaoSec}>Tentar de novo</a></Aviso>
        ) : anuncios.length === 0 ? (
          <Vazio titulo={busca || regiao || loja ? "Nenhum anúncio com estes filtros" : filtro.status ? "Nenhum anúncio nesta situação" : "Nenhum anúncio cadastrado"}>
            <a href={LINK_ADMIN_ANUNCIOS} className={estiloBotaoSec}>Ver todos os anúncios</a>
          </Vazio>
        ) : (
          <ul className="divide-y divide-borda rounded-card border border-borda bg-cartao">
            {anuncios.map((anuncio) => {
              const situacao = ROTULO_ANUNCIO[anuncio.status];
              const titulo = anuncio.titulo?.trim() || "Anúncio sem título";
              return (
                <li key={anuncio.id} className="py-1">
                  <Link href={linkAdminAnuncio(anuncio.id)} prefetch={false}
                    className="grid min-h-toque items-center gap-1 rounded-campo px-3 py-1 text-sm [overflow-wrap:anywhere] hover:bg-fundo @3xs/lista:grid-cols-[minmax(0,1fr)_auto] @3xs/lista:gap-2">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-beringela">{titulo}</h3>
                      <p className="text-sm text-texto-suave">
                        {[anuncio.vitrines_lojas?.nome, anuncio.cidade].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-legenda text-texto-suave tabular-nums">Atualizado em {quando(anuncio.atualizado_em)}</p>
                    </div>
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 @3xs/lista:max-w-40 @3xs/lista:flex-col @3xs/lista:items-end @3xs/lista:text-right">
                      <span className="text-lg font-bold text-beringela tabular-nums">{preco(anuncio.preco_centavos)}</span>
                      <Badge variant={situacao.cor}>{situacao.texto}</Badge>
                      <span className="inline-flex items-center text-legenda font-semibold text-laranja-escuro">
                        Gerenciar<ChevronRight aria-hidden className="size-4" />
                      </span>
                    </div>
                  </Link>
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
