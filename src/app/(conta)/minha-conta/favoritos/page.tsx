import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChevronLeft, Heart, Search } from "lucide-react";
import { meusFavoritos, FAVORITOS_POR_PAGINA } from "@/lib/dados/favoritos";
import { vitrineNovaAtiva } from "@/lib/dados/vitrine-completa";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { ListaFavoritos } from "@/components/conta/lista-favoritos";

export const metadata: Metadata = { title: "Favoritos" };
export const dynamic = "force-dynamic";
const caminho = "/minha-conta/favoritos";

export default async function PaginaFavoritos({ searchParams }: { searchParams: Promise<{ pagina?: string | string[] }> }) {
  const sp = await searchParams;
  const pagina = typeof sp.pagina === "string" && /^\d{1,6}$/.test(sp.pagina) ? Math.max(1, Math.min(100000, Number(sp.pagina))) : 1;
  // A chave da vitrine nova vale pela região da pessoa (a mesma que o lembrete no sino usa).
  const [dados, conta] = await Promise.all([meusFavoritos(pagina).catch(() => null), meuPerfilEVitrine(true).catch(() => null)]);
  const radar = conta && dados?.itens.length ? await vitrineNovaAtiva(conta.perfil.microrregiao_id).catch(() => false) : false;
  const paginas = dados ? Math.max(1, Math.ceil(dados.total / FAVORITOS_POR_PAGINA)) : 1;
  // A remoção do último item de uma página volta para a última página ainda existente.
  if (dados && pagina > paginas) redirect(`${caminho}?pagina=${paginas}`);
  const voltarHref = pagina > 1 ? `${caminho}?pagina=${pagina}` : caminho;
  return <PaginaConta larga>
    <div className="flex items-center gap-2">
      <a href="/minha-conta" aria-label="Voltar para Minha conta" className={classesBotao("texto", false, "px-0 text-beringela", "toque")}>
        <ChevronLeft className="size-5" aria-hidden />
      </a>
      <div className="min-w-0 flex-1">
        <TopoConta
          voltar={null}
          titulo="Favoritos"
          texto={dados?.total ? `${dados.total} ${dados.total === 1 ? "anúncio salvo" : "anúncios salvos"}` : undefined}
          acao={dados?.total ? <Botao href="/busca" tamanho="toque" variante="texto" className="px-1" icone={<Search />}>Buscar</Botao> : undefined}
        />
      </div>
    </div>
    {!dados ? (
      <Vazio titulo="Não conseguimos carregar seus favoritos" texto="Sua lista continua guardada." icone={<Heart />} className="mx-auto max-w-xl gap-2 p-3">
        <a href={voltarHref} className={classesBotao("primario", true, "px-2", "acao")}>Tentar novamente</a>
      </Vazio>
    ) : dados.total === 0 ? (
      <Vazio titulo="Você ainda não tem favoritos" texto="Toque no coração dos anúncios que gostar." icone={<Heart />} className="mx-auto max-w-xl gap-2 p-3">
        <Botao href="/busca" tamanho="acao" larguraTotal icone={<Search />}>Encontrar anúncios</Botao>
      </Vazio>
    ) : <>
      <ListaFavoritos itens={dados.itens} radar={radar} voltarHref={voltarHref} />
      {paginas > 1 && <nav aria-label="Páginas dos favoritos" className="flex flex-wrap items-center justify-center gap-2">
        {pagina > 1 && <Botao href={`${caminho}?pagina=${pagina - 1}`} tamanho="toque" className="px-2" variante="secundario">Anterior</Botao>}
        <span className="text-sm text-texto-suave tabular-nums">Página {pagina} de {paginas}</span>
        {pagina < paginas && <Botao href={`${caminho}?pagina=${pagina + 1}`} tamanho="toque" className="px-2" variante="secundario">Próxima</Botao>}
      </nav>}
    </>}
  </PaginaConta>;
}
