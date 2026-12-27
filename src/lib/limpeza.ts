import "server-only";
import { clerkClient } from "@clerk/nextjs/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { apagarConta, limparFilaArquivos } from "@/lib/conta-exclusao";
import { registrarFalha } from "@/lib/falhas";

export type ResultadoLimpeza = { contas: number; lojas: number; anuncios: number; falhas: number };

// Guarda uma linha por execução (quando rodou, quantos itens apagou, quantos falharam) para o cartão da tela Hoje.
// Falha aqui não pode mudar o resultado da limpeza.
async function anotarExecucao(db: ReturnType<typeof supabaseAdmin>, quantidade: number, falhas: number): Promise<void> {
  try {
    await db.rpc("registrar_limpeza", { p_quantidade: quantidade, p_falhas: falhas });
  } catch {
    // o painel fica sem esta execução; a limpeza segue igual
  }
}

/**
 * Apaga de vez o que passou do prazo da lixeira (ou foi antecipado pelo admin): contas (no Clerk
 * e no banco), lojas e anúncios, e as fotos que ninguém mais usa. Provas e pagamentos ficam.
 * Cada item é independente: uma falha não impede os outros e a próxima execução tenta de novo.
 */
export async function executarLimpeza(): Promise<ResultadoLimpeza> {
  const db = supabaseAdmin();
  const fila = await db.rpc("limpeza_pendente");
  if (fila.error) {
    await anotarExecucao(db, 0, 1);
    throw new Error(fila.error.message);
  }
  const { contas = [], lojas = [], anuncios = [] } = (fila.data ?? {}) as { contas?: string[]; lojas?: string[]; anuncios?: string[] };
  const resultado: ResultadoLimpeza = { contas: 0, lojas: 0, anuncios: 0, falhas: 0 };

  for (const id of contas) {
    try {
      // Reserva no banco antes de apagar no Clerk: quem cancelou depois da fila não é apagado.
      const reserva = await db.rpc("limpeza_reservar_conta", { p_id: id });
      if (reserva.error) throw new Error(reserva.error.message);
      if (!reserva.data) continue;
      try {
        await (await clerkClient()).users.deleteUser(id);
      } catch (e) {
        if ((e as { status?: number }).status !== 404) throw e; // 404: já apagada no Clerk
      }
      await apagarConta(id); // o webhook user.deleted também chama; é idempotente
      resultado.contas++;
    } catch (e) {
      resultado.falhas++;
      console.error("limpeza conta", id, e);
    }
  }
  for (const id of lojas) {
    try {
      // As fotos ficam na fila do banco e saem do Storage no fim.
      const r = await db.rpc("purgar_loja", { p_loja: id });
      if (r.error) throw new Error(r.error.message);
      resultado.lojas++;
    } catch (e) {
      resultado.falhas++;
      console.error("limpeza loja", id, e);
    }
  }
  for (const id of anuncios) {
    try {
      const r = await db.rpc("purgar_anuncio", { p_id: id });
      if (r.error) throw new Error(r.error.message);
      resultado.anuncios++;
    } catch (e) {
      resultado.falhas++;
      console.error("limpeza anuncio", id, e);
    }
  }
  try {
    await limparFilaArquivos(db);
  } catch (e) {
    resultado.falhas++;
    console.error("limpeza arquivos", e);
  }
  // Anota no painel quantos itens falharam; o resultado devolvido não muda.
  if (resultado.falhas > 0) await registrarFalha("limpeza_lixeira", resultado.falhas);
  await anotarExecucao(db, resultado.contas + resultado.lojas + resultado.anuncios, resultado.falhas);
  return resultado;
}
