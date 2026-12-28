import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { cabecalhoEvolutionConfere, pedidoDeMensagem, saidaSemNumeroLegivel, segredoEvolution } from "@/lib/whatsapp/evolution";
import { registrarFalha } from "@/lib/falhas";

export const dynamic = "force-dynamic";

// Webhook de entrada da Evolution (mensagens recebidas). Só mensagem de pessoa com número legível faz efeito:
// SAIR (ou PARAR, STOP, CANCELAR, frase curta de saída) desliga o aviso do Radar por WhatsApp e cancela a fila dele.
// A entrada normal preserva a identidade, a hora de origem e a referência da resposta quando disponíveis.
// IDs e texto bruto não são registrados. O banco decide quando uma mensagem autoriza a reativação.
export async function POST(req: Request) {
  const segredo = segredoEvolution();
  if (!segredo) return recusaDeFalha();
  if (!cabecalhoEvolutionConfere(req.headers.get("authorization"), segredo)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ ok: true, ignorado: "corpo" });
  }
  const pedido = pedidoDeMensagem(corpo);
  if (!pedido) {
    // Frase de saída cujo número não se lê (conversa @lid sem campo de número): não dá para desligar ninguém,
    // então a saída fica só contada no painel (sem número nem texto). Falha ao contar não muda a resposta.
    if (saidaSemNumeroLegivel(corpo)) {
      console.warn("whatsapp evolution: saida sem numero legivel (conversa sem campo de numero)");
      await registrarFalha("whatsapp_webhook").catch(() => undefined);
    }
    return NextResponse.json({ ok: true, ignorado: "sem pedido" });
  }

  let db;
  try {
    db = supabaseAdmin();
  } catch {
    return recusaDeFalha();
  }
  const horaSaida = pedido.intencao === "sair" ? pedido.ocorreuEm : undefined;
  const { error } = pedido.intencao !== "outra" && (pedido.evento || horaSaida)
    ? await db.rpc("whatsapp_radar_evento", {
      p_numero: pedido.numero,
      p_intencao: pedido.intencao,
      p_comando: pedido.intencao === "sair" ? pedido.comando : null,
      p_evento: pedido.evento?.id ?? null,
      p_ocorreu_em: pedido.evento?.ocorreuEm ?? horaSaida ?? null,
      p_citada: pedido.intencao === "sim" ? pedido.evento?.citada ?? null : null,
    })
    : pedido.intencao === "sair"
    ? await db.rpc("whatsapp_sair", { p_numero: pedido.numero, p_comando: pedido.comando })
    : pedido.intencao === "outra"
    ? await db.rpc("whatsapp_radar_mensagem_com_contexto", { p_numero: pedido.numero, p_hash: pedido.hash })
    : await db.rpc("whatsapp_mensagem_recebida", { p_numero: pedido.numero, p_intencao: pedido.intencao, p_hash: pedido.hash });
  if (error) {
    console.error("whatsapp evolution: falha ao registrar a mensagem", error.code);
    return recusaDeFalha();
  }
  return NextResponse.json({ ok: true });
}

// Falha do banco: a resposta é a mesma de antes. Aqui só fica anotada no painel.
async function recusaDeFalha() {
  await registrarFalha("whatsapp_webhook");
  return NextResponse.json({ ok: false }, { status: 503 });
}
