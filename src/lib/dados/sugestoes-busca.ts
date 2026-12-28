import "server-only";
import { seguro } from "@/lib/dados/seguro";
import { regiaoAtual } from "@/lib/dados/regiao";
import type { Regiao } from "@/lib/tipos";
import { listarCategorias, totaisCategorias } from "@/lib/dados/categorias";
import { buscarAnuncios } from "@/lib/dados/anuncios";
import { lojasCatalogo } from "@/lib/dados/catalogo";
import { arvoreComAnuncios, enxugarArvore } from "@/lib/categorias-arvore";
import { linkAnuncio, linkLoja, preco } from "@/lib/formato";
import {
  SEM_SUGESTOES,
  LIMITE_LOJAS,
  consultasAnuncios,
  filtrarAnuncios,
  filtrarLojas,
  sugerirCategorias,
  termoSugestao,
  type SugestoesBusca,
} from "@/lib/sugestoes-busca";

/** Página do catálogo de lojas (o banco devolve no máximo 48 por vez) e quantas páginas ler no máximo. */
const LOJAS_POR_PAGINA = 48;
const PAGINAS_LOJAS = 4;
/** Anúncios pedidos ao banco antes de ficar só com os 5 cujo título combina (o banco também acha pela descrição). */
const ANUNCIOS_CANDIDATOS = 15;

/** Mesmo texto na mesma região: a resposta fica guardada por pouco tempo (o banco não é consultado de novo). */
const TEMPO_GUARDADO_MS = 60_000;
const MAX_GUARDADAS = 500;
const guardadas = new Map<string, { ate: number; dados: SugestoesBusca }>();

/** Por visitante, por minuto. Passou do limite: a tela segue sem sugestões (Enter faz a busca normal). */
const PEDIDOS_POR_MINUTO = 120;
const MAX_VISITANTES = 5000;
const pedidos = new Map<string, number[]>();
export function dentroDoLimiteSugestoes(visitante: string, agora = Date.now()): boolean {
  const recentes = (pedidos.get(visitante) ?? []).filter((t) => agora - t < 60_000);
  const cabe = recentes.length < PEDIDOS_POR_MINUTO;
  if (cabe) recentes.push(agora);
  pedidos.delete(visitante);
  pedidos.set(visitante, recentes);
  for (const quem of pedidos.keys()) {
    if (pedidos.size <= MAX_VISITANTES) break;
    pedidos.delete(quem);
  }
  return cabe;
}

/**
 * Sugestões para o que a pessoa está digitando, só da região escolhida: categorias com anúncio,
 * lojas e anúncios. Cada parte que falhar fica vazia; as outras aparecem.
 */
export async function sugestoesBusca(texto: string): Promise<SugestoesBusca> {
  const q = termoSugestao(texto);
  if (!q) return SEM_SUGESTOES;
  const regiao = await seguro(regiaoAtual, null);
  if (!regiao) return SEM_SUGESTOES;
  const chave = `${regiao.id}|${regiao.cidade ?? ""}|${q.toLowerCase().replace(/\s+/g, " ")}`;
  const ja = guardadas.get(chave);
  if (ja && ja.ate > Date.now()) return ja.dados;
  const dados = await buscarSugestoes(q, regiao);
  guardadas.delete(chave);
  guardadas.set(chave, { ate: Date.now() + TEMPO_GUARDADO_MS, dados });
  for (const quem of guardadas.keys()) {
    if (guardadas.size <= MAX_GUARDADAS) break;
    guardadas.delete(quem);
  }
  return dados;
}

async function buscarSugestoes(q: string, regiao: Regiao): Promise<SugestoesBusca> {
  const consultas = consultasAnuncios(q);
  const [categorias, lojas, anuncios] = await Promise.all([
    seguro(async () => {
      const [arvore, totais] = await Promise.all([listarCategorias(), totaisCategorias(regiao.id, regiao.cidade)]);
      return sugerirCategorias(arvoreComAnuncios(enxugarArvore(arvore), totais), q);
    }, []),
    seguro(async () => {
      // O maior pedaço seleciona candidatos no banco. Confirme os demais
      // prefixos aqui para "pad pao" continuar encontrando "Padaria Pão".
      const pagina = (offset: number) => lojasCatalogo(regiao, null, LOJAS_POR_PAGINA, offset, false, consultas.at(-1));
      const primeira = await pagina(0);
      const filtrar = (itens: typeof primeira) => filtrarLojas(itens.map(l => ({ nome: l.nome, cidade: l.cidade, href: linkLoja(l.slug) })), q);
      const encontradas = filtrar(primeira);
      if (encontradas.length === LIMITE_LOJAS || primeira.length < LOJAS_POR_PAGINA) return encontradas;
      const total = Number(primeira[0]?.total ?? 0);
      const paginas = Math.min(PAGINAS_LOJAS, Math.ceil(total / LOJAS_POR_PAGINA));
      const resto = await Promise.all(
        Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => pagina((i + 1) * LOJAS_POR_PAGINA)),
      );
      return filtrar([primeira, ...resto].flat());
    }, []),
    seguro(async () => {
      const respostas = await Promise.all(
        consultas.map((c) => buscarAnuncios({ q: c, regiao: regiao.slug, cidade: regiao.cidade, limite: ANUNCIOS_CANDIDATOS }, { resumida: true })),
      );
      const porId = new Map(respostas.flatMap((r) => r.anuncios).map((a) => [a.id, a]));
      return filtrarAnuncios([...porId.values()], q).map((a) => ({
        tipo: "anuncio" as const,
        nome: a.titulo,
        detalhe: [preco(a.preco_centavos), a.cidade].filter(Boolean).join(" · "),
        href: linkAnuncio(a.id, a.titulo, a.slug),
      }));
    }, []),
  ]);
  return { categorias, lojas, anuncios };
}
