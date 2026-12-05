"use server";

import { auth } from "@clerk/nextjs/server";
import { anuncioPublico } from "@/lib/dados/anuncios";
import { completarCards } from "@/lib/dados/cards-extra";
import { conversasLigadas } from "@/lib/dados/conversas";
import { ehUuid } from "@/lib/formato";
import { montarResumo, type RespostaResumo } from "@/lib/resumo-anuncio";

/**
 * Início no computador: o que o painel ao lado da lista mostra do anúncio clicado.
 * Só anúncio ativo é devolvido; qualquer outro caso vira "fora do ar". Nunca lança.
 */
export async function resumoDoAnuncio(id: string): Promise<RespostaResumo> {
  if (typeof id !== "string" || !ehUuid(id)) return { ok: false, motivo: "fora_do_ar" };
  try {
    const a = await anuncioPublico(id);
    if (!a || a.status !== "ativo") return { ok: false, motivo: "fora_do_ar" };
    // Preço de antes, UF, conversas e sessão são secundários: a falha deles não derruba o resumo.
    const [extra, conversas, logado] = await Promise.all([
      completarCards([{ id: a.id }]).then(([e]) => e, () => undefined),
      conversasLigadas().catch(() => false),
      auth().then(({ userId }) => !!userId, () => false),
    ]);
    const resumo = montarResumo(a, extra);
    if (!resumo) return { ok: false, motivo: "fora_do_ar" };
    return { ok: true, resumo, logado, conversas };
  } catch {
    return { ok: false, motivo: "erro" };
  }
}
