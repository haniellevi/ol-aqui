import "server-only";
import { cache } from "react";
import { menuPublico } from "@/lib/dados/menu-publico";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { CidadeComRegiao } from "@/lib/cidades";
import type { Cidade, Regiao } from "@/lib/tipos";
import { ehUuid } from "@/lib/formato";

/** ID da cidade, nome antigo ou regiao:<id> para a microrregião inteira. */
export const COOKIE_CIDADE = "olaki_cidade";
/** Região-piloto, usada enquanto o visitante não escolhe a cidade. */
export const REGIAO_PADRAO = "corrente-pi";

type LinhaRegiao = { id: string; slug: string; nome: string; cidade_sede: string | null };

/**
 * Região do visitante: a da cidade guardada no cookie ou, sem cookie, a região-piloto.
 * Lê cookies, então a página que chamar fica dinâmica.
 */
export const regiaoAtual = cache(async (): Promise<Regiao | null> => {
  const salvo = (await cookies()).get(COOKIE_CIDADE)?.value; // primeiro: marca a página como dinâmica
  return lerRegiao(salvo);
});

async function lerRegiao(salvo: string | undefined): Promise<Regiao | null> {
  const db = await createClient();
  const cidadeEscolhida = salvo ? safeDecode(salvo).trim().slice(0, 80) : null;

  if (cidadeEscolhida) {
    const regional = cidadeEscolhida.startsWith("regiao:");
    const valor = regional ? cidadeEscolhida.slice(7) : cidadeEscolhida;
    const porId = ehUuid(valor);
    if (regional && !porId) return lerRegiao(undefined);
    const { data, error } = await db
      .from("cidades")
      .select("id, nome, microrregioes!inner(id, slug, nome, cidade_sede, ativa)")
      .eq("ativa", true)
      .eq(regional ? "microrregiao_id" : porId ? "id" : "nome", valor)
      .eq("microrregioes.ativa", true)
      .limit(porId ? 1 : 2);
    if (error) throw new Error("Não foi possível carregar sua região.");
    // O cookie antigo só tinha o nome. Em caso de homônimos, não escolha uma UF ao acaso.
    const c = data?.length === 1 ? data[0] : null;
    const r = c?.microrregioes as unknown as LinhaRegiao | undefined;
    if (c && r) return {
      id: r.id, slug: r.slug, nome: r.nome, cidadeSede: r.cidade_sede,
      ...(regional ? { cidade: null, todaRegiao: true } : { cidade: c.nome, cidadeId: c.id }),
    };
  }

  const { data: r, error } = await db
    .from("microrregioes")
    .select("id, slug, nome, cidade_sede")
    .eq("slug", REGIAO_PADRAO)
    .eq("ativa", true)
    .maybeSingle<LinhaRegiao>();
  if (error) throw new Error("Não foi possível carregar sua região.");
  return r ? { id: r.id, slug: r.slug, nome: r.nome, cidadeSede: r.cidade_sede, cidade: null, todaRegiao: true } : null;
}

/** Cidades ativas de uma região (seletor de cidade, filtro de busca, passo "Local"). */
export const listarCidades = cache(async (microrregiaoId: string, uso?: "menu"): Promise<Cidade[]> => {
  if (uso === "menu") {
    const cidades = await listarCidadesAtivas("menu").catch(() => null);
    // Uma lista truncada pelo limite da API não substitui a leitura regional.
    if (cidades && cidades.length < 1000) return cidades.filter((c) => c.microrregiao_id === microrregiaoId);
  }
  const db = await createClient();
  const { data, error } = await db
    .from("cidades")
    .select("id, nome, uf, microrregiao_id")
    .eq("microrregiao_id", microrregiaoId)
    .eq("ativa", true)
    .order("nome");
  if (error) throw new Error("Não foi possível carregar as cidades.");
  return (data ?? []) as Cidade[];
});

/** Cidades que podem ser escolhidas no cabeçalho e na página de cidades. */
const cidadesDoMenu = menuPublico(() => lerCidadesAtivas("publico"));
export const listarCidadesAtivas = cache((uso?: "menu") => uso === "menu" ? cidadesDoMenu() : lerCidadesAtivas());

async function lerCidadesAtivas(acesso?: "publico"): Promise<CidadeComRegiao[]> {
  const db = await createClient(acesso);
  const { data, error } = await db.from("cidades")
    .select("id, nome, uf, microrregiao_id, microrregioes!inner(ativa, nome)")
    .eq("ativa", true).eq("microrregioes.ativa", true).order("nome").order("id");
  if (error) throw new Error("Não foi possível carregar as cidades.");
  return (data ?? []) as unknown as CidadeComRegiao[];
}

function safeDecode(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}
