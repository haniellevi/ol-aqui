"use server";
// Aceite dos termos e da privacidade (faixa "Atualizamos os termos" e /completar-perfil).
// Usa a sessão da pessoa: a função do banco confere quem é e se as versões ainda estão no ar.
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { traduzirErro } from "@/lib/erros";

export type RespostaAceite = { ok: true } | { ok: false; erro: string; mudou?: boolean; sessaoExpirada?: boolean };

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Aceita as versões que a pessoa viu (ids). Se uma saiu do ar no meio, devolve mudou = true. */
export async function aceitarTermos(ids: string[], contaExibida: string): Promise<RespostaAceite> {
  const lista = Array.isArray(ids) ? [...new Set(ids.filter((i) => typeof i === "string" && ID.test(i)))].slice(0, 10) : [];
  if (lista.length === 0) return { ok: false, erro: "Não há nada para aceitar." };
  try {
    const { userId } = await auth();
    if (!userId) return { ok: false, erro: "Sua sessão terminou. Entre de novo para aceitar os documentos.", sessaoExpirada: true };
    if (contaExibida !== userId) return { ok: false, erro: "A conta mudou. Atualize a página e confira os documentos." };
    const db = await createClient();
    // O banco ignora aceites repetidos do mesmo usuário e da mesma versão.
    // Repete só falhas transitórias e nunca troca os documentos que a pessoa viu.
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      try {
        const { error } = await db.rpc("aceitar_documentos_legais", { p_documentos: lista });
        if (!error) break;
        if (!tentativa && (!error.code || ["PGRST003", "57014", "53300"].includes(error.code))) continue;
        console.warn("aceite-documentos", error.code || "transporte");
        return { ok: false, erro: traduzirErro(error).mensagem, mudou: /mudaram agora/i.test(error.message ?? ""), sessaoExpirada: error.code === "28000" };
      } catch (erro) {
        if (tentativa || !(erro instanceof TypeError)) throw erro;
      }
    }
  } catch {
    console.warn("aceite-documentos", "falha ao confirmar");
    return { ok: false, erro: "Não foi possível confirmar o aceite. Atualize a página e tente novamente." };
  }
  revalidatePath("/", "layout");
  return { ok: true };
}
