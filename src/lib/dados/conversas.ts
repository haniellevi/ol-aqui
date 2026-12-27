import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@/lib/supabase/server";
import { seguro } from "@/lib/dados/seguro";
import { ehUuid } from "@/lib/formato";
import type { AvisoConversa, DetalheConversa, MensagemConversa, MensagemConversaAdmin, ResumoConversa } from "@/lib/tipos-conversas";

// Leituras das Conversas. O banco só devolve o que a pessoa pode ver (quem participa da conversa).

/** Chave conversas.ativa do painel (desligada até o "sim" do Raniel). */
export const conversasLigadas = cache(async (): Promise<boolean> => {
  const db = await createClient();
  const { data, error } = await db.rpc("conversas_ligadas");
  if (error || typeof data !== "boolean") throw new Error("Não foi possível verificar as conversas.");
  return data;
});

async function lerLista<T>(nome: string, args?: Record<string, string | null>): Promise<T[]> {
  const db = await createClient();
  const { data, error } = await db.rpc(nome, args);
  if (error || !Array.isArray(data) || data.some((item) => !item || typeof item !== "object" || typeof item.id !== "string" || !item.id)) {
    throw new Error("Não foi possível carregar as conversas.");
  }
  return data as T[];
}

export const minhasConversas = cache(async (): Promise<ResumoConversa[]> => {
  if (!(await auth()).userId) return [];
  return lerLista("minhas_conversas");
});

/** Aviso do banco (conversa_aviso). Falha aqui não derruba a conversa: o banco continua recusando o envio. */
async function lerAviso(id: string): Promise<AvisoConversa | null> {
  const db = await createClient();
  const { data, error } = await db.rpc("conversa_aviso", { p_conversa: id });
  return !error && (data === "saiu" || data === "plano") ? data : null;
}

export const detalheConversa = cache(async (id: string): Promise<DetalheConversa | null> => {
  if (!ehUuid(id) || !(await auth()).userId) return null;
  const linhas = await lerLista<Omit<DetalheConversa, "aviso">>("conversa_detalhe", { p_conversa: id });
  const linha = linhas[0];
  if (!linha) return null;
  return { ...linha, aviso: await lerAviso(id) };
});

/** O último horário vira o cursor da próxima busca. Não avance se o lote veio incompleto. */
export function mensagensValidas(dados: unknown): dados is MensagemConversa[] {
  return Array.isArray(dados) && dados.every((m) =>
    typeof m?.id === "string" && ehUuid(m.id) &&
    typeof m.criado_em === "string" && Number.isFinite(Date.parse(m.criado_em)) &&
    ["cliente", "loja", "sistema"].includes(m.lado) &&
    ["texto", "anuncio", "proposta", "sistema"].includes(m.tipo) &&
    (typeof m.texto === "string" || (m.texto === null && m.tipo !== "texto"))
  );
}

export const mensagensDaConversa = cache(async (id: string): Promise<MensagemConversa[]> => {
  if (!ehUuid(id) || !(await auth()).userId) return [];
  const linhas = await lerLista("conversa_mensagens_de", { p_conversa: id, p_depois: null });
  if (!mensagensValidas(linhas)) throw new Error("Não foi possível carregar as mensagens.");
  return linhas;
});

/** Bolinha do ícone Conversas. Lança erro para a rota responder 503 (o ícone esconde a bolinha). */
export async function conversasNaoLidas(): Promise<number> {
  const { userId } = await auth();
  if (!userId) throw new Error("Entre na sua conta.");
  const db = await createClient();
  const { data, error } = await db.rpc("conversas_nao_lidas");
  if (error || typeof data !== "number" || !Number.isSafeInteger(data) || data < 0) throw new Error("Não foi possível contar as conversas.");
  return data;
}

/** Leitura da equipe (só conversa denunciada; o banco registra cada leitura). */
export async function lerConversaAdmin(id: string): Promise<{ ok: true; mensagens: MensagemConversaAdmin[] } | { ok: false; erro: string }> {
  if (!ehUuid(id)) return { ok: false, erro: "Conversa não encontrada." };
  const db = await createClient();
  const { data, error } = await db.rpc("admin_ler_conversa", { p_conversa: id });
  if (error) return { ok: false, erro: error.code === "42501" ? "Só dá para ler conversa com denúncia aberta ou decidida dentro do prazo." : "Não foi possível abrir a conversa agora." };
  return { ok: true, mensagens: Array.isArray(data) ? (data as MensagemConversaAdmin[]) : [] };
}

/** "Já comprei" (IA do Radar): a pergunta pendente desta conversa. Só o cliente recebe; erro = sem faixa. */
export async function jaCompreiPendente(id: string): Promise<{ pedido_id: string; pedido_titulo: string } | null> {
  const { userId } = await auth();
  if (!userId || !ehUuid(id)) return null;
  return seguro(async () => {
    const db = await createClient();
    const { data, error } = await db.rpc("ja_comprei_pendente", { p_conversa: id });
    const linha = !error && Array.isArray(data) ? data[0] : null;
    return linha && typeof linha.pedido_id === "string" && ehUuid(linha.pedido_id) && typeof linha.pedido_titulo === "string"
      ? { pedido_id: linha.pedido_id, pedido_titulo: linha.pedido_titulo } : null;
  }, null);
}
