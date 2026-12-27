import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Lista fechada de tipos de falha. Tem de ser igual à do banco (migração 20261227030000); o teste confere.
export const TIPOS_FALHA = [
  "cobranca_webhook", "cobranca_criacao", "limpeza_lixeira", "limpeza_documento_pf",
  "whatsapp_travada", "whatsapp_incerta", "whatsapp_webhook", "rotina_nao_rodou",
  "rotina_respondeu_erro", "funil", "medicao", "erro_tela", "erro_pagina_global",
  "leitura_banco", "webhook_conta",
] as const;
export type TipoFalha = (typeof TIPOS_FALHA)[number];

// Falhas de situação: a checagem de hora em hora as grava enquanto o problema existir, então somem sozinhas.
// (limpeza_lixeira também entra como evento quando um item da limpeza falha; a checagem o mantém enquanto a lixeira estiver vencida.)
export const TIPOS_SITUACAO: readonly TipoFalha[] = [
  "rotina_nao_rodou", "whatsapp_incerta", "whatsapp_travada", "limpeza_documento_pf", "limpeza_lixeira",
];

const ESPERA_MAXIMA_MS = 2000;
const INTERVALO_EVENTO_MS = 60_000;
const ultimoEvento = new Map<TipoFalha, number>();

/**
 * Anota uma falha no painel (tela Hoje). Nunca lança: a falha de registro não pode derrubar
 * a ação de quem usa o site. Espera no máximo 2 segundos e não grava o mesmo evento mais de
 * uma vez por minuto neste processo. `estado = true` grava a situação atual (substitui o número).
 */
export async function registrarFalha(tipo: TipoFalha, quantidade = 1, estado = false): Promise<void> {
  try {
    if (!(TIPOS_FALHA as readonly string[]).includes(tipo)) return;
    if (!estado) {
      const agora = Date.now();
      const anterior = ultimoEvento.get(tipo);
      if (anterior !== undefined && agora - anterior < INTERVALO_EVENTO_MS) return;
      ultimoEvento.set(tipo, agora);
    }
    await supabaseAdmin()
      .rpc("registrar_falha", { p_tipo: tipo, p_quantidade: quantidade, p_estado: estado })
      .abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
  } catch {
    // Sem registro não há tragédia: a ação da pessoa segue normalmente.
  }
}
