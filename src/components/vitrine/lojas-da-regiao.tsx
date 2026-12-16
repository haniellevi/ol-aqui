import "server-only";
import { categoriasDasLojas, lojasComOferta } from "@/lib/dados/catalogo";
import { tiposDasLojas } from "@/lib/tipos-de-loja";
import type { CategoriaLeve } from "@/lib/categorias-arvore";
import type { Regiao } from "@/lib/tipos";
import { FaixaLojas } from "@/components/vitrine/faixa-lojas";

// Início: o único bloco de lojas da tela (DESIGN.md, seção 9). Lojas da região no topo do feed (fileira que rola para o lado, com tipo de loja).
// O tipo sai das categorias dos anúncios de cada loja; sem essa leitura, o filtro some.
export async function carregarLojasDaRegiao(regiao: Regiao, arvore: CategoriaLeve[]) {
  const limite = 24;
  // Lojas que pagaram destaque vêm primeiro, com "Patrocinado" (antes era um segundo bloco, "Lojas em destaque").
  const [pagas, todas] = await Promise.all([lojasComOferta(regiao, null, 12, 0, true).catch(() => []), lojasComOferta(regiao, null, limite).catch(() => [])]);
  const idsPagas = new Set(pagas.map((l) => l.id));
  const lojas = [...pagas, ...todas.filter((l) => !idsPagas.has(l.id))];
  // Com uma loja ou sem produtos, filtrar por tipo não muda o resultado.
  const comProdutos = lojas.filter((l) => l.produtos_ativos > 0);
  const categorias = lojas.length > 1 && comProdutos.length ? await categoriasDasLojas(comProdutos.map((l) => l.id)) : new Map<string, string[]>();
  const { porLoja, tipos } = tiposDasLojas(lojas, categorias, arvore);
  return {
    tipos,
    lojas: lojas.map((l) => ({
      id: l.id, slug: l.slug, nome: l.nome, logo_url: l.logo_url, verificada: l.verificada,
      produtos: l.produtos_ativos, patrocinada: idsPagas.has(l.id), tipos: porLoja.get(l.id) ?? [],
    })),
  };
}

export function LojasDaRegiao({ titulo, dados }: {
  titulo: string;
  dados: Awaited<ReturnType<typeof carregarLojasDaRegiao>>;
}) {
  return <FaixaLojas titulo={titulo} {...dados} />;
}
