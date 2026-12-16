import { formatarNome } from "@/lib/formatar-nome";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Botao } from "@/components/ui/botao";
import { NativeSelect } from "@/components/ui/native-select";
import { GradeAnuncios } from "@/components/anuncio/grade-anuncios";
import { Vazio } from "@/components/ui/vazio";
import { SeloLoja } from "@/components/vitrine/selos";
import { AvatarVitrine } from "@/components/vitrine/avatar-vitrine";
import { lugarDaRegiao } from "@/components/busca/parametros";
import { anunciosCatalogo, lojasComOferta } from "@/lib/dados/catalogo";
import { listarCategorias } from "@/lib/dados/categorias";
import { regiaoAtual } from "@/lib/dados/regiao";
import { linkLoja } from "@/lib/formato";

export const metadata = { title: "Catálogo de lojas" };

const LIMITE = 24;
function numeroPagina(v: string | undefined) {
  return typeof v === "string" && /^\d{1,4}$/.test(v) ? Math.min(4000, Math.max(1, Number(v))) : 1;
}

export default async function CatalogoLojas({ searchParams }: {
  searchParams: Promise<{ nicho?: string; lojas?: string; produtos?: string; q?: string | string[] }>;
}) {
  const [regiao, categorias, params] = await Promise.all([regiaoAtual(), listarCategorias("menu"), searchParams]);
  const busca = typeof params.q === "string" ? params.q.trim().replace(/\s+/g, " ").slice(0, 80) : "";
  const nicho = categorias.flatMap((c) => [c, ...c.filhas]).find((c) => c.slug === params.nicho)?.slug ?? null;
  const paginaLojas = numeroPagina(params.lojas);
  const paginaProdutos = numeroPagina(params.produtos);
  const [lojas, produtos] = regiao ? await Promise.all([
    lojasComOferta(regiao, nicho, LIMITE, (paginaLojas - 1) * LIMITE, false, busca),
    busca ? Promise.resolve([]) : anunciosCatalogo(regiao, "lojas", LIMITE, nicho, (paginaProdutos - 1) * LIMITE),
  ]) : [[], []];

  const totalLojas = Number(lojas[0]?.total ?? 0);

  function paginar(tipo: "lojas" | "produtos", pagina: number, total: number) {
    if (pagina === 1 && total <= LIMITE) return null;
    function destino(n: number) {
      const parametros = new URLSearchParams();
      if (busca) parametros.set("q", busca);
      if (nicho) parametros.set("nicho", nicho);
      parametros.set("lojas", String(tipo === "lojas" ? n : paginaLojas));
      parametros.set("produtos", String(tipo === "produtos" ? n : paginaProdutos));
      return `/lojas?${parametros}#${tipo}`;
    }
    return (
      <div className="flex flex-wrap justify-center gap-3">
        {pagina > 1 && <Botao href={destino(pagina - 1)} variante="secundario" tamanho="toque">Anterior</Botao>}
        {pagina < 4000 && total > pagina * LIMITE && <Botao href={destino(pagina + 1)} variante="secundario" tamanho="toque">Próxima</Botao>}
      </div>
    );
  }

  return (
    <main data-comprador className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-2 md:gap-3 md:py-4">
      <header className="flex items-center gap-2">
        <Botao href="/" variante="texto" tamanho="toque" className="gap-0 px-2 md:gap-2" icone={<ChevronLeft />}>
          <span className="sr-only md:not-sr-only">Voltar ao início</span>
        </Botao>
        <h1 className="text-titulo font-semibold [overflow-wrap:anywhere] text-beringela">Lojas de {lugarDaRegiao(regiao)}</h1>
      </header>
      <CampoBusca key={`${nicho ?? ""}|${busca}`} caminho="/lojas" id="busca-loja" rotulo="Buscar lojas pelo nome" placeholder="Buscar pelo nome da loja" valor={busca} maxLength={80}>
        <NativeSelect name="nicho" aria-label="Categoria da loja" defaultValue={nicho ?? ""} className="sm:max-w-xs [&>select]:h-toque!">
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <optgroup key={c.id} label={c.nome}>
              <option value={c.slug}>Todos em {c.nome}</option>
              {c.filhas.map((f) => <option key={f.id} value={f.slug}>{f.nome}</option>)}
            </optgroup>
          ))}
        </NativeSelect>
      </CampoBusca>
      <section id="lojas" aria-labelledby="titulo-lojas" className="scroll-mt-20 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="titulo-lojas" className={totalLojas ? "text-base font-semibold text-beringela tabular-nums" : "sr-only"}>
            {totalLojas ? `${totalLojas} ${totalLojas === 1 ? "loja" : "lojas"}` : "Lojas encontradas"}
          </h2>
          {lojas.length > 0 && (busca || nicho) && (
            <Botao href={busca && nicho ? `/lojas?nicho=${encodeURIComponent(nicho)}` : "/lojas"} variante="texto" tamanho="toque" className="px-1">
              {busca ? "Limpar busca" : "Limpar categoria"}
            </Botao>
          )}
          {produtos.length > 0 && (
            <Botao href="#produtos" variante="texto" tamanho="toque" className="px-1">Ver produtos</Botao>
          )}
        </div>
        {lojas.length === 0 ? (
          <Vazio titulo={busca ? `Nenhuma loja encontrada para “${busca}”` : "Nenhuma loja nesta seleção"}>
            <Botao href={busca && nicho ? `/lojas?nicho=${encodeURIComponent(nicho)}` : "/lojas"} variante="secundario" tamanho="toque">
              {busca ? "Limpar busca" : nicho || paginaLojas > 1 ? "Ver todas as lojas" : "Atualizar lojas"}
            </Botao>
          </Vazio>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {lojas.map((l) => (
              <li key={l.id} className="min-w-0">
                <Link prefetch={false} href={linkLoja(l.slug)} className="flex h-full min-h-toque items-center gap-2 rounded-card border border-borda bg-cartao px-3 py-2 hover:border-laranja-escuro focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                  <AvatarVitrine nome={l.nome} logo={l.logo_url} tamanho="sm" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 [overflow-wrap:anywhere]">
                    <strong className="text-base font-semibold text-beringela">{formatarNome(l.nome)}</strong>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-legenda text-texto-suave">
                      <span>{l.cidade}</span>
                      <span>{l.produtos_ativos > 0 ? `${l.produtos_ativos} ${l.produtos_ativos === 1 ? "produto ativo" : "produtos ativos"}` : "Ainda sem produtos ativos"}</span>
                      {l.verificada && <SeloLoja />}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-laranja-escuro" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {paginar("lojas", paginaLojas, totalLojas)}
      </section>
      {!busca && <section id="produtos" aria-labelledby="titulo-produtos" className="scroll-mt-20 space-y-2">
        <h2 id="titulo-produtos" className={produtos.length ? "text-lg font-semibold text-beringela" : "sr-only"}>Produtos das lojas</h2>
        <GradeAnuncios anuncios={produtos} prioridade={lojas.length >= 12 ? 0 : 2} vazio={paginaProdutos > 1 ? <p className="text-sm text-texto-suave">Não há mais produtos aqui.</p> : null} />
        {paginar("produtos", paginaProdutos, Number(produtos[0]?.total ?? 0))}
      </section>}
    </main>
  );
}
