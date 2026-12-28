import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@/lib/supabase/server";
import { ehUuid } from "@/lib/formato";

/** Etapa P5b: em qual loja a pessoa está trabalhando (a própria ou uma que ela ajuda). */
export const COOKIE_LOJA = "loja_ativa";
export const LOJA_MUDOU = "A loja selecionada mudou. Atualize a página para continuar.";

export type LojaOpcao = { id: string; nome: string; dono: boolean; responsavel?: string };

export const responsaveisDasLojas = cache(async () => {
  const { data, error } = await (await createClient()).rpc("responsaveis_das_minhas_lojas");
  const nomes = new Map<string, string>();
  if (!error && Array.isArray(data)) {
    for (const r of data) if (ehUuid(r.loja_id) && r.responsavel) nomes.set(r.loja_id, r.responsavel);
  }
  return nomes;
});

export const minhasLojas = cache(async () => (await createClient()).rpc("minhas_lojas"));

/** Minha vitrine (qualquer tipo) + lojas que eu ajudo. A dona vem primeiro. Erro → só o que deu para ler. */
export const lojasQueCuido = cache(async (): Promise<LojaOpcao[]> => {
  const { userId } = await auth();
  if (!userId) return [];
  const db = await createClient();
  const [propria, ajudo] = await Promise.all([
    db.from("vitrines_lojas").select("id, nome").eq("dono_id", userId).maybeSingle<{ id: string; nome: string }>(),
    minhasLojas(),
  ]);
  // Falha de leitura não é "sem loja": sobe o erro para a tela oferecer tentar de novo.
  if (propria.error) throw new Error("Não foi possível carregar suas lojas. Tente novamente.");
  const lista: LojaOpcao[] = propria.data ? [{ id: propria.data.id, nome: propria.data.nome, dono: true }] : [];
  for (const l of (Array.isArray(ajudo.data) ? ajudo.data : []) as LojaOpcao[]) {
    if (!l.dono && ehUuid(l.id) && !lista.some((x) => x.id === l.id)) lista.push({ id: l.id, nome: l.nome, dono: false });
  }
  if (lista.some((l) => !l.dono)) {
    const nomes = await responsaveisDasLojas();
    for (const l of lista) if (!l.dono) l.responsavel = nomes.get(l.id);
  }
  return lista;
});

/** Loja escolhida: a do cookie (se ainda vale), senão a própria, senão a primeira que ajuda. */
export const lojaEscolhida = cache(async (): Promise<LojaOpcao | null> => {
  const lista = await lojasQueCuido();
  if (!lista.length) return null;
  const guardada = (await cookies()).get(COOKIE_LOJA)?.value;
  return lista.find((l) => l.id === guardada) ?? lista[0];
});

/**
 * Etapa P6: passa a trabalhar na loja `id` (mesmo cookie do seletor), só se a pessoa cuida dela.
 * Usado depois de descartar um anúncio, para a aba Lixeira abrir na loja do anúncio.
 */
export async function guardarLojaEscolhida(id: string): Promise<boolean> {
  if (!(await lojasQueCuido()).some((l) => l.id === id)) return false;
  await selecionarLojaConfirmada(id);
  return true;
}

/** Para IDs já confirmados pelo banco. A leitura sempre confere o vínculo de novo. */
export async function selecionarLojaConfirmada(id: string): Promise<void> {
  (await cookies()).set(COOKIE_LOJA, id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
}
