import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Alert } from "@/components/ui/alert";
import { Botao, classesBotao } from "@/components/ui/botao";
import { NativeSelect } from "@/components/ui/native-select";
import { GradeAnuncios } from "@/components/anuncio/grade-anuncios";
import { Vazio } from "@/components/ui/vazio";
import { SeloLoja } from "@/components/vitrine/selos";
import { AvatarVitrine } from "@/components/vitrine/avatar-vitrine";
import { lugarDaRegiao } from "@/components/busca/parametros";
import { nomeCaminho, percorrer } from "@/lib/categorias-arvore";
import { anunciosCatalogo, lojasComOferta } from "@/lib/dados/catalogo";
import { listarCategorias } from "@/lib/dados/categorias";
import { regiaoAtual } from "@/lib/dados/regiao";
import { seguro } from "@/lib/dados/seguro";
import { linkLoja } from "@/lib/formato";
import { formatarNome } from "@/lib/formatar-nome";
import { linkCidades } from "@/lib/cidades";

export const metadata = { title: "Catálogo de lojas" };

const LIMITE = 24;
function numeroPagina(v: string | undefined) {
  return typeof v === "string" && /^\d{1,4}$/.test(v) ? Math.min(4000, Math.max(1, Number(v))) : 1;
}

export default async function CatalogoLojas({ searchParams }: {
  searchParams: Promise<{ nicho?: string; lojas?: string; produtos?: string; q?: string | string[] }>;
}) {
  const menu = seguro(() => listarCategorias("menu"), null);
  const [regiao, params] = await Promise.all([seguro(regiaoAtual, undefined), searchParams]);
  const busca = typeof params.q === "string" ? params.q.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  // Sem categoria escolhida, as duas listas não precisam esperar pelo menu.
  const filtro = typeof params.nicho === "string" ? params.nicho : "";
  const opcoes = filtro ? await menu : [];
  const nicho = filtro && opcoes ? percorrer(opcoes).find(({ no }) => no.slug === filtro)?.no.slug ?? null : null;
  const paginaLojas = numeroPagina(params.lojas);
  const paginaProdutos = numeroPagina(params.produtos);
  const [categorias, lojas, produtos] = await Promise.all([
    menu,
    regiao && opcoes ? seguro(() => lojasComOferta(regiao, nicho, LIMITE, (paginaLojas - 1) * LIMITE, false, busca), null) : [],
    regiao && opcoes && !busca ? seguro(() => anunciosCatalogo(regiao, "lojas", LIMITE, nicho, (paginaProdutos - 1) * LIMITE), null) : [],
  ]);

  const totalLojas = Number(lojas?.[0]?.total ?? 0);
  const semBusca = nicho ? `/lojas?nicho=${encodeURIComponent(nicho)}` : "/lojas";
  const semCategoria = busca ? `/lojas?${new URLSearchParams({ q: busca })}` : "/lojas";

  function parametrosDaPagina(tipo: "lojas" | "produtos", pagina?: number) {
    const parametros = new URLSearchParams();
    if (busca) parametros.set("q", busca);
    if (nicho || !opcoes) parametros.set("nicho", nicho ?? filtro);
    const l = tipo === "lojas" && pagina ? pagina : paginaLojas;
    const p = tipo === "produtos" && pagina ? pagina : paginaProdutos;
    if (l > 1) parametros.set("lojas", String(l));
    if (p > 1 && !busca) parametros.set("produtos", String(p));
    return parametros;
  }

  function destino(tipo: "lojas" | "produtos", pagina?: number) {
    const parametros = parametrosDaPagina(tipo, pagina);
    return `/lojas${parametros.size ? `?${parametros}` : ""}#${tipo}`;
  }

  // Um link para a mesma página só mudaria a âncora, sem refazer a leitura.
  function tentarNovamente() {
    return (
      <form action="/lojas" method="get">
        {Array.from(parametrosDaPagina("lojas"), ([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <Botao type="submit" variante="secundario" tamanho="toque">Tentar novamente</Botao>
      </form>
    );
  }

  function paginar(tipo: "lojas" | "produtos", pagina: number, total: number) {
    if (pagina === 1 && total <= LIMITE) return null;
    return (
      <nav aria-label={`Páginas de ${tipo}`} className="flex flex-wrap items-center justify-center gap-2">
        {pagina > 1 && <Botao href={destino(tipo, pagina - 1)} variante="secundario" tamanho="toque">Anterior</Botao>}
        <span className="text-sm text-texto-suave tabular-nums">Página {pagina}</span>
        {pagina < 4000 && total > pagina * LIMITE && <Botao href={destino(tipo, pagina + 1)} variante="secundario" tamanho="toque">Próxima</Botao>}
      </nav>
    );
  }

  const limpar = (
    <>
      {busca && <Botao href={semBusca} variante="texto" tamanho="toque" className="px-1 text-sm">Limpar busca</Botao>}
      {nicho && <Botao href={semCategoria} variante="texto" tamanho="toque" className="px-1 text-sm">Limpar categoria</Botao>}
    </>
  );

  return (
    <main data-comprador data-catalogo-lojas id="lojas" className="mx-auto flex w-full max-w-6xl scroll-mt-20 flex-col gap-2 px-3 py-2 md:gap-3 md:px-4 md:py-4">
      <header className="flex items-center gap-2">
        <Botao href="/" variante="texto" tamanho="toque" className="gap-0 px-2 md:gap-2" icone={<ChevronLeft />}>
          <span className="sr-only md:not-sr-only">Voltar ao início</span>
        </Botao>
        <h1 className="text-titulo font-semibold [overflow-wrap:anywhere] text-beringela">Lojas de {lugarDaRegiao(regiao)}</h1>
      </header>
      {!categorias && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-2">
          Não foi possível carregar as categorias. {tentarNovamente()}
        </Alert>
      )}
      {opcoes && <CampoBusca key={`${nicho ?? ""}|${busca}`} caminho="/lojas" id="busca-loja" rotulo="Buscar lojas pelo nome" placeholder="Buscar loja" valor={busca} maxLength={80}>
        {categorias && <NativeSelect name="nicho" aria-label="Categoria da loja" defaultValue={nicho ?? ""} className="grow basis-32 max-sm:has-[option:checked:not([value=''])]:basis-full sm:max-w-xs sm:basis-60 [&>select]:min-h-toque!">
          <option value="">Categoria</option>
          {categorias.map((c) => (
            <optgroup key={c.id} label={c.nome}>
              <option value={c.slug}>Todos em {c.nome}</option>
              {percorrer(c.filhas).map(({ no, caminho }) => <option key={no.id} value={no.slug}>{nomeCaminho(caminho)}</option>)}
            </optgroup>
          ))}
        </NativeSelect>}
      </CampoBusca>}
      {opcoes && <section aria-labelledby="titulo-lojas" className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="titulo-lojas" className={totalLojas ? "mr-auto text-base font-semibold text-beringela tabular-nums" : "sr-only"}>
            {totalLojas ? `${totalLojas} ${totalLojas === 1 ? "loja" : "lojas"}` : "Lojas encontradas"}
          </h2>
          {!!lojas?.length && limpar}
          {!!produtos?.length && (
            <a href="#produtos" className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Ver produtos <ArrowDown aria-hidden /></a>
          )}
        </div>
        {regiao === null ? (
          <Vazio titulo="Escolha uma cidade para ver as lojas">
            <Botao href={linkCidades(destino("lojas"))} variante="secundario" tamanho="toque">Escolher cidade</Botao>
          </Vazio>
        ) : !regiao || !lojas ? (
          <Vazio titulo="Não foi possível carregar as lojas">
            {tentarNovamente()}
          </Vazio>
        ) : lojas.length === 0 ? (
          <Vazio titulo={paginaLojas > 1 ? "Não há mais lojas nesta página" : busca ? `Nenhuma loja encontrada para “${busca}”` : "Nenhuma loja nesta seleção"}>
            {paginaLojas > 1 ? (
              <Botao href={destino("lojas", 1)} variante="secundario" tamanho="toque">Ver primeiras lojas</Botao>
            ) : busca || nicho ? (
              <div className="flex flex-wrap justify-center gap-2">{limpar}</div>
            ) : (
              <Botao href={linkCidades("/lojas")} variante="secundario" tamanho="toque">Escolher outra cidade</Botao>
            )}
          </Vazio>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {lojas.map((l) => (
              <li key={l.id} className="@container min-w-0">
                <Link prefetch={false} href={linkLoja(l.slug)} className="flex h-full min-h-toque items-center gap-2 rounded-card border border-borda bg-cartao px-2 py-1 hover:border-laranja-escuro focus-visible:outline-3 focus-visible:outline-laranja-escuro md:px-3 md:py-2 @max-3xs:grid @max-3xs:grid-cols-[1fr_auto]">
                  <AvatarVitrine nome={l.nome} logo={l.logo_url} tamanho="sm" />
                  <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere] @max-3xs:col-span-full @max-3xs:row-start-2">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <strong className="text-sm font-semibold text-beringela md:text-base">{formatarNome(l.nome)}</strong>
                      {l.verificada && <SeloLoja />}
                    </span>
                    <span className="text-legenda text-texto-suave">
                      {l.cidade} · {l.produtos_ativos > 0 ? `${l.produtos_ativos} ${l.produtos_ativos === 1 ? "produto ativo" : "produtos ativos"}` : "Ainda sem produtos ativos"}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-laranja-escuro" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {regiao && lojas && paginar("lojas", paginaLojas, totalLojas)}
      </section>}
      {opcoes && regiao && !busca && <section id="produtos" aria-labelledby="titulo-produtos" className="scroll-mt-20 space-y-2">
        <div className={produtos && !produtos.length && paginaProdutos === 1 ? "sr-only" : "flex flex-wrap items-center justify-between gap-2"}>
          <h2 id="titulo-produtos" className="text-lg font-semibold text-beringela">Produtos das lojas</h2>
          {(!!produtos?.length || paginaProdutos > 1) && <a href="#lojas" className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Ver lojas <ArrowUp aria-hidden /></a>}
        </div>
        {produtos ? (
          <>
            <GradeAnuncios anuncios={produtos} voltarHref={destino("produtos")} prioridade={(lojas?.length ?? 0) >= 12 ? 0 : 2} vazio={paginaProdutos > 1 ? <p className="text-sm text-texto-suave">Não há mais produtos aqui.</p> : null} />
            {paginar("produtos", paginaProdutos, Number(produtos[0]?.total ?? 0))}
          </>
        ) : (
          <Vazio titulo="Não foi possível carregar os produtos">
            {tentarNovamente()}
          </Vazio>
        )}
      </section>}
    </main>
  );
}
