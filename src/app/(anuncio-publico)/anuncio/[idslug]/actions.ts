"use server";

import { definirFavorito } from "@/app/(conta)/minha-conta/favoritos/actions";
import { permiteEstatistica } from "@/lib/metricas/gate-servidor";
import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { garantirPerfil } from "@/lib/perfil";
import { traduzirErro } from "@/lib/erros";
import { ehUuid } from "@/lib/formato";
import type { Resultado, TipoEvento } from "@/lib/tipos";

// Ações da página do anúncio: contar visita/clique, favoritar e denunciar.
// Quem decide o que vale é o banco (registrar_evento, RLS de favoritos e denúncias).

const TIPOS: TipoEvento[] = ["visualizacao", "clique_whatsapp", "compartilhar"];

/**
 * Conta uma visualização ou clique no WhatsApp. O banco ignora repetição do mesmo visitante,
 * o próprio dono e anúncio fora do ar. Nunca lança erro (a pessoa não precisa saber).
 */
export async function registrarEvento(anuncioId: string, tipo: TipoEvento): Promise<boolean> {
  if (!ehUuid(anuncioId) || !TIPOS.includes(tipo)) return false;
  try {
    if (!(await permiteEstatistica())) return false;
    // A conta serve apenas para excluir o dono; não entra no hash da medição.
    const visitante = (await cookies()).get("mr_medicao_visitante")?.value;
    if (!visitante || !/^[0-9a-f-]{36}$/.test(visitante)) return false;
    const { userId } = await auth();
    const { data, error } = await supabaseAdmin().rpc("registrar_evento", {
      anuncio_id: anuncioId,
      tipo,
      visitante,
      usuario: userId ?? null,
      // Palavra da busca: só conta junto com a visualização (o banco normaliza de novo).
      termo: null,
    });
    return !error && data === true;
  } catch {
    return false;
  }
}

const PRECISA_ENTRAR = { mensagem: "Entre na sua conta para continuar.", codigo: "28000" } as const;

/** Liga/desliga o favorito. Sem login devolve código 28000 (a tela manda para /entrar). */
export async function alternarFavorito(anuncioId: string, favoritar: boolean): Promise<Resultado<{ favorito: boolean }>> {
  return definirFavorito(anuncioId, favoritar);
}

/** Motivos prontos (F9) → motivo aceito pelo banco (tabela denuncias). */
const MOTIVOS: Record<string, { motivo: string; detalhe?: string }> = {
  pagamento: { motivo: "golpe", detalhe: "Pediu pagamento antecipado" },
  falso: { motivo: "falso" },
  preco: { motivo: "golpe", detalhe: "Preço enganoso" },
  proibido: { motivo: "proibido" },
  ofensivo: { motivo: "ofensivo" },
  repetido: { motivo: "duplicado" },
  outro: { motivo: "outro" },
};

export type EstadoDenuncia = { ok: boolean; mensagem: string; precisaEntrar?: boolean; precisaCelular?: boolean } | null;

/** Formulário "Denunciar" (useActionState). Exige login: a regra do banco guarda quem denunciou. */
export async function denunciarAnuncio(_anterior: EstadoDenuncia, form: FormData): Promise<EstadoDenuncia> {
  const anuncioId = String(form.get("anuncio_id") ?? "");
  const chave = String(form.get("motivo") ?? "");
  const texto = String(form.get("detalhes") ?? "").trim().slice(0, 900);
  const m = Object.hasOwn(MOTIVOS, chave) ? MOTIVOS[chave] : null;
  if (!ehUuid(anuncioId)) return { ok: false, mensagem: "Anúncio não encontrado." };
  if (!m) return { ok: false, mensagem: "Escolha um motivo." };
  if (chave === "outro" && texto.length < 5) return { ok: false, mensagem: "Conte em poucas palavras o que aconteceu." };

  try {
    const { userId } = await auth();
    if (!userId) return { ok: false, mensagem: PRECISA_ENTRAR.mensagem, precisaEntrar: true };
    await garantirPerfil();
    const db = await createClient();
    const detalhes = [m.detalhe, texto].filter(Boolean).join(": ") || null;
    const { error } = await db
      .from("denuncias")
      .insert({ alvo_tipo: "anuncio", alvo_id: anuncioId, denunciante_id: userId, motivo: m.motivo, detalhes });
    if (error?.code === "23505") return { ok: true, mensagem: "Você já denunciou este anúncio. Obrigado, vamos olhar." };
    // Regra da conta (chave do painel): denunciar exige WhatsApp confirmado.
    if (error?.details === "campo:celular") {
      return { ok: false, mensagem: "Para denunciar, confirme seu WhatsApp. Depois você volta para cá.", precisaCelular: true };
    }
    if (error) return { ok: false, mensagem: traduzirErro(error).mensagem };
    return { ok: true, mensagem: "Denúncia enviada. Obrigado! A equipe do Mercado da Região vai olhar." };
  } catch {
    return { ok: false, mensagem: traduzirErro(null).mensagem };
  }
}
