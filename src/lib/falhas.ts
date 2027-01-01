import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Lista fechada de tipos de falha. Tem de ser igual à do banco (última migração que mexe na lista: 20270102020000); o teste confere.
export const TIPOS_FALHA = [
  "cobranca_webhook", "cobranca_criacao", "limpeza_lixeira", "limpeza_documento_pf",
  "whatsapp_travada", "whatsapp_incerta", "whatsapp_webhook", "rotina_nao_rodou",
  "rotina_respondeu_erro", "funil", "medicao", "erro_tela", "erro_pagina_global",
  "leitura_banco", "webhook_conta", "premiado_numero",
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
// Quantidade de eventos que chegaram dentro da janela de um minuto: entra no próximo registro do mesmo tipo.
const pendente = new Map<TipoFalha, number>();

/**
 * Anota uma falha no painel (tela Hoje). Nunca lança: a falha de registro não pode derrubar
 * a ação de quem usa o site. Espera no máximo 2 segundos. Neste processo, o mesmo tipo grava no
 * máximo uma vez por minuto; os eventos que chegam nesse intervalo somam no próximo registro.
 * `estado = true` grava a situação atual (substitui o número).
 */
export async function registrarFalha(tipo: TipoFalha, quantidade = 1, estado = false): Promise<void> {
  try {
    if (!(TIPOS_FALHA as readonly string[]).includes(tipo)) return;
    let total = quantidade;
    if (!estado) {
      const agora = Date.now();
      const anterior = ultimoEvento.get(tipo);
      if (anterior !== undefined && agora - anterior < INTERVALO_EVENTO_MS) {
        pendente.set(tipo, (pendente.get(tipo) ?? 0) + quantidade);
        return;
      }
      ultimoEvento.set(tipo, agora);
      total += pendente.get(tipo) ?? 0;
      pendente.delete(tipo);
    }
    await supabaseAdmin()
      .rpc("registrar_falha", { p_tipo: tipo, p_quantidade: total, p_estado: estado })
      .abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
  } catch {
    // Sem registro não há tragédia: a ação da pessoa segue normalmente.
  }
}
