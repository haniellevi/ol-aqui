import type { Metadata } from "next";
import { comParametros, filtrosAoTrocarCategoria, type ParametrosUrl } from "@/components/busca/parametros";
import { FaixaCategorias } from "@/components/categorias/faixa-categorias";
import { classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { Voltar } from "@/components/ui/voltar";
import { enxugarArvore } from "@/lib/categorias-arvore";
import { listarCategorias } from "@/lib/dados/categorias";
import { seguro } from "@/lib/dados/seguro";

export const metadata: Metadata = {
  title: "Todas as categorias",
  description: "Encontre anúncios por categoria na sua região.",
};

export default async function PaginaCategorias({ searchParams }: { searchParams?: Promise<ParametrosUrl> } = {}) {
  const [categorias, sp] = await Promise.all([seguro(() => listarCategorias("menu"), []), searchParams]);
  const filtros = filtrosAoTrocarCategoria(sp ?? {});

  return (
    <main data-comprador data-categorias className="@container mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 md:gap-3 md:py-4">
      <header className="flex min-w-0 items-center gap-2">
        <Voltar compacto />
        <h1 className="text-titulo font-semibold [overflow-wrap:anywhere] text-beringela">Categorias</h1>
      </header>
      {categorias.length === 0 ? (
        <Vazio titulo="Não conseguimos carregar as categorias." texto="Confira a internet e tente de novo.">
          <a href={comParametros("/categorias", filtros)} className={classesBotao("primario", false, "", "acao")}>Tentar de novo</a>
        </Vazio>
      ) : (
        <FaixaCategorias modo="diretorio" arvore={enxugarArvore(categorias)} filtros={filtros} />
      )}
    </main>
  );
}
