import "server-only";
import { lojaEscolhida, lojasQueCuido } from "@/lib/dados/loja-ativa";
import { edicaoAdmin } from "@/lib/dados/edicao-admin";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@/lib/supabase/server";
import { seguro } from "@/lib/dados/seguro";
import { regiaoAtual } from "@/lib/dados/regiao";
import { completarCards } from "@/lib/dados/cards-extra";
import { ehSlugAnuncio, ehUuid } from "@/lib/formato";
import type {
  AnuncioCard,
  AnuncioPublico,
  FaixaPreco,
  MeuAnuncio,
  ParametrosBusca,
  ResultadoBusca,
  StatusAnuncio,
  Vitrine,
} from "@/lib/tipos";

/**
 * Busca de anúncios. Só anúncios ativos de vendedores ativos.
 * Sem `regiao` usa a região do visitante; passe `regiao: null` para buscar em todas.
 * Falhas são tratadas pela tela de erro, sem simular catálogo vazio.
 */
export async function buscarAnuncios(p: ParametrosBusca = {}, { resumida = false } = {}): Promise<ResultadoBusca> {
  const local = p.regiao === undefined ? await regiaoAtual() : null;
  const regiao = p.regiao === undefined ? local?.slug : p.regiao;
  const args: Record<string, unknown> = {
    q: limpo(p.q),
    categoria_slug: limpo(p.categoria),
    cidade: limpo(local?.cidade ?? p.cidade),
    preco_min: p.precoMin ?? null,
    preco_max: p.precoMax ?? null,
    filtros: p.filtros && Object.keys(p.filtros).length ? p.filtros : null,
    ordem: p.ordem ?? null,
    microrregiao_slug: regiao,
    limite: p.limite ?? null,
    deslocamento: p.deslocamento ?? null,
  };
  // manda só o que foi preenchido (o resto fica com o padrão da função no banco)
  for (const k of Object.keys(args)) if (args[k] == null) delete args[k];

  const db = await createClient();
  // Sugestões e contagens não exibem o preço anterior nem a UF.
  const consulta = p.facetas ? "buscar_facetas_cards" : resumida ? "buscar_anuncios" : "buscar_anuncios_cards";
  let { data, error } = await db.rpc(consulta, args);
  // Compatibilidade durante a publicação da função e a atualização do catálogo da API.
  const anterior = consulta !== "buscar_anuncios" && (error?.code === "PGRST202" || error?.code === "42883");
  if (anterior) ({ data, error } = await db.rpc(p.facetas ? "buscar_anuncios_com_facetas" : "buscar_anuncios", args));
  const linhas = p.facetas ? data?.anuncios : data;
  if (error || !Array.isArray(linhas)) throw new Error("Não foi possível consultar os anúncios.");
  const cards = (linhas as AnuncioCard[]).map((a) => ({ ...a, atributos: a.atributos ?? {}, total: Number(a.total) }));
  const anuncios = anterior ? await completarCards(cards) : cards;
  if (p.facetas) return { anuncios, total: Number(data.total), facetas: data.facetas };
  return { anuncios, total: anuncios[0]?.total ?? 0 };
}

/**
 * Anúncio para a página pública (ou prévia "Revisar" do dono).
 * Visitante só vê ativo/vendido; dono e admin veem qualquer status. Não achou → null.
 */
export const anuncioPublico = cache(async (id: string): Promise<AnuncioPublico | null> => {
  if (!ehUuid(id)) return null;
  const db = await createClient();
  const { data, error } = await db.rpc("anuncio_publico", { anuncio_id: id });
  if (error || !Array.isArray(data)) throw new Error("Não foi possível carregar o anúncio. Tente novamente.");
  if (!data[0] || data[0].status === "excluido") return null;
  const a = data[0] as AnuncioPublico;
  return { ...a, fotos: a.fotos ?? [], atributos: a.atributos ?? {}, campos: a.campos ?? [] };
});

/** Acha o anúncio pelo endereço curto (/anuncio/<slug>), com a mesma visibilidade da página. Não achou → null. */
export const anuncioIdPorSlug = cache(async (slug: string): Promise<string | null> => {
  if (!ehSlugAnuncio(slug)) return null;
  const db = await createClient();
  const { data, error } = await db.rpc("anuncio_id_por_slug", { p_slug: slug });
  if (error) throw new Error("Não foi possível carregar o anúncio. Tente novamente.");
  return typeof data === "string" ? data : null;
});

/** Faixa de preço dos anúncios parecidos na região (25% a 75%). minimo/maximo null = poucos anúncios. */
export async function faixaPreco(categoriaId: string, microrregiaoId: string | null = null): Promise<FaixaPreco | null> {
  if (!ehUuid(categoriaId)) return null;
  return seguro(() => lerFaixa(categoriaId, microrregiaoId), null);
}

async function lerFaixa(categoriaId: string, microrregiaoId: string | null): Promise<FaixaPreco | null> {
  const db = await createClient();
  const { data, error } = await db.rpc("faixa_preco_regiao", { categoria_id: categoriaId, microrregiao_id: microrregiaoId });
  const linha = Array.isArray(data) ? data[0] : data;
  if (error || !linha) return null;
  return {
    minimo: linha.minimo == null ? null : Number(linha.minimo),
    maximo: linha.maximo == null ? null : Number(linha.maximo),
    quantidade: Number(linha.quantidade ?? 0),
  };
}

const COLUNAS_CARD =
  "id, slug, titulo, preco_centavos, aceita_troca, cidade, bairro, fotos, atributos, publicado_em, criado_em, destaque_ate, categorias!anuncios_categoria_id_fkey(slug, nome)";

type LinhaCard = {
  id: string;
  slug: string | null;
  titulo: string;
  preco_centavos: number | null;
  aceita_troca: boolean;
  cidade: string;
  bairro: string | null;
  fotos: string[] | null;
  atributos: AnuncioCard["atributos"] | null;
  publicado_em: string | null;
  criado_em: string;
  destaque_ate: string | null;
  categorias: { slug: string; nome: string } | null;
};

/** Anúncios ativos do perfil público, destaques primeiro e depois os mais novos. */
export async function anunciosDaVitrine(v: Vitrine, limite = 48): Promise<AnuncioCard[]> {
  const db = await createClient();
  const { data, error } = await db
    .from("anuncios")
    .select(COLUNAS_CARD)
    .eq("vitrine_id", v.id)
    .eq("status", "ativo")
    .order("publicado_em", { ascending: false, nullsFirst: false })
    .limit(Math.min(Math.max(limite, 1), 96));
  if (error || !data) throw new Error("Não foi possível carregar os anúncios do vendedor.");
  const agora = Date.now();
  const cards = (data as unknown as LinhaCard[]).map<AnuncioCard>((a) => ({
    id: a.id,
    slug: a.slug,
    titulo: a.titulo,
    preco_centavos: a.preco_centavos,
    aceita_troca: a.aceita_troca,
    cidade: a.cidade,
    bairro: a.bairro,
    capa: a.fotos?.[0] ?? null,
    atributos: a.atributos ?? {},
    criado_em: a.publicado_em ?? a.criado_em,
    categoria_slug: a.categorias?.slug ?? null,
    categoria_nome: a.categorias?.nome ?? null,
    vitrine_nome: v.nome,
    vitrine_slug: v.slug,
    vitrine_selo: v.selo_loja_verificada,
    vitrine_tipo: v.tipo,
    destaque: !!a.destaque_ate && new Date(a.destaque_ate).getTime() > agora,
    total: data.length,
  }));
  return (await completarCards(cards)).sort((x, y) => Number(y.destaque) - Number(x.destaque));
}

const COLUNAS_MEU =
  "id, slug, vitrine_id, categoria_id, titulo, descricao, preco_centavos, aceita_troca, cidade, bairro, fotos, atributos, status, visualizacoes, cliques_whatsapp, total_favoritos, destaque_ate, pago_ate, motivo_analise, excluido_em, status_antes_exclusao, publicado_em, vendido_em, criado_em, atualizado_em, pronto_em, vitrines_lojas!inner(dono_id)";

const COLUNAS_LOJA = COLUNAS_MEU.replace(", vitrines_lojas!inner(dono_id)", "");

function semDono(a: MeuAnuncio & { vitrines_lojas?: unknown }): MeuAnuncio {
  const { vitrines_lojas: _dono, ...resto } = a;
  void _dono;
  return { ...resto, fotos: resto.fotos ?? [], atributos: resto.atributos ?? {} };
}

/**
 * Um anúncio do usuário logado (rascunho para continuar, editar, prévia).
 * Confere o dono pela vitrine: anúncio de outra pessoa ou sem login → null.
 */
export const meuAnuncio = cache(async (id: string): Promise<MeuAnuncio | null> => {
  const { userId } = await auth();
  if (!userId || !ehUuid(id)) return null;
  const db = await createClient();
  const { data, error } = await db
    .from("anuncios")
    .select(COLUNAS_MEU)
    .eq("id", id)
    .eq("vitrines_lojas.dono_id", userId)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar seu rascunho. Tente de novo.");
  if (!data) return null;
  return semDono(data as unknown as MeuAnuncio);
});

/**
 * Etapa P5b: um anúncio de qualquer loja que a pessoa cuida (a própria ou uma que ela ajuda), não só
 * da escolhida no seletor: o Merc cria rascunhos na loja própria mesmo com outra loja escolhida.
 * Usado em Meus anúncios e Anunciar. A RLS confere de novo quem pode ver.
 */
export const anuncioDaLoja = cache(async (id: string): Promise<MeuAnuncio | null> => {
  if (!ehUuid(id)) return null;
  const lojas = (await lojasQueCuido()).map((l) => l.id);
  const db = await createClient();
  let { data, error } = lojas.length
    ? await db.from("anuncios").select(COLUNAS_LOJA).eq("id", id).in("vitrine_id", lojas).maybeSingle()
    : { data: null, error: null };
  // P5b-2a: super admin com a edição aberta (motivo e prazo) abre o anúncio de outra pessoa.
  if (!error && !data && (await edicaoAdmin(id))) ({ data, error } = await db.from("anuncios").select(COLUNAS_LOJA).eq("id", id).maybeSingle());
  if (error) throw new Error("Não foi possível carregar seu rascunho. Tente de novo.");
  return data ? semDono(data as unknown as MeuAnuncio) : null;
});

/** A loja é sempre resolvida pela sessão, inclusive ao seguir um link de paginação. */
export async function anunciosDaLoja(status: readonly StatusAnuncio[], pagina: number, tamanho: number): Promise<MeuAnuncio[]> {
  const loja = await lojaEscolhida();
  if (!loja) return [];
  const db = await createClient();
  const { data, error } = await db.from("anuncios").select(`${COLUNAS_LOJA}, fixado_na_loja`).eq("vitrine_id", loja.id)
    .in("status", status).order("atualizado_em", { ascending: false }).order("id", { ascending: false })
    .range((pagina - 1) * tamanho, pagina * tamanho - 1);
  if (error || !Array.isArray(data)) throw new Error("Não foi possível carregar seus anúncios. Tente de novo.");
  return (data as unknown as MeuAnuncio[]).map(semDono);
}

export async function contagensDaLoja(): Promise<Map<StatusAnuncio, number>> {
  const loja = await lojaEscolhida();
  if (!loja) return new Map();
  const db = await createClient();
  const { data, error } = await db.rpc("contagens_anuncios_loja", { p_vitrine: loja.id });
  if (error || !Array.isArray(data)) throw new Error("Não foi possível contar seus anúncios.");
  return new Map(data.map((linha) => [linha.situacao, Number(linha.quantidade)]));
}

/** Confirma os avisos de alteração independentemente da página atual. */
export async function statusDaLoja(id: unknown): Promise<StatusAnuncio | null> {
  if (typeof id !== "string" || !ehUuid(id)) return null;
  const loja = await lojaEscolhida();
  if (!loja) return null;
  const db = await createClient();
  const { data, error } = await db.from("anuncios").select("status").eq("vitrine_id", loja.id).eq("id", id).maybeSingle();
  if (error) throw new Error("Não foi possível confirmar a alteração.");
  return data?.status ?? null;
}

/** Os mais recentes para a assistente da conta. */
export async function meusAnuncios(): Promise<MeuAnuncio[]> {
  return lerMeus();
}

async function lerMeus(): Promise<MeuAnuncio[]> {
  const { userId } = await auth();
  if (!userId) return [];
  const db = await createClient();
  const { data, error } = await db
    .from("anuncios")
    .select(COLUNAS_MEU)
    .eq("vitrines_lojas.dono_id", userId)
    .order("atualizado_em", { ascending: false })
    .order("id", { ascending: false })
    .limit(20);
  if (error || !Array.isArray(data)) throw new Error("Não foi possível carregar seus anúncios. Tente de novo.");
  return (data as unknown as MeuAnuncio[]).map(semDono);
}

function limpo(t: string | null | undefined) {
  const s = (t ?? "").trim();
  return s ? s.slice(0, 120) : null;
}
