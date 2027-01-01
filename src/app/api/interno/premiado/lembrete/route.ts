import { NextResponse } from "next/server";
import { registrarFalha } from "@/lib/falhas";
import { segredoModeracaoConfere } from "@/lib/moderacao-ia";
import { chavesPush, enviarPush } from "@/lib/premiado/push";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Teto: 200 aparelhos por chamada, uma chamada a cada 5 minutos das 9h00 às 10h55, cerca de 4.800 por manhã. Quem passar
// disso fica só com o sino. Cada envio é um pedido para fora: o plano pago da Cloudflare deixa 10 mil por chamada, o
// gratuito só 50.
const LOTE = 200;
const JUNTOS = 6; // a Cloudflare abre no máximo 6 conexões por vez
const PRAZO_MS = 45_000; // a rotina do banco espera 60 segundos pela resposta

// Chamada pela rotina do banco (premiado_lembrete_disparar), com o mesmo segredo interno da moderação. O banco escolhe os
// aparelhos e já marca o dia neles: o que falhar aqui não é tentado de novo hoje.
export async function POST(req: Request) {
  if (!segredoModeracaoConfere(req.headers.get("authorization"))) return NextResponse.json({ ok: false }, { status: 401 });
  // Sem chave não se pega aparelho: pegar gastaria o envio do dia.
  const chaves = chavesPush();
  if (!chaves) return NextResponse.json({ ok: true, enviados: 0 });
  const fim = Date.now() + PRAZO_MS;
  const ids = { ok: [] as string[], apagar: [] as string[], falha: [] as string[] };
  let problema = false;
  try {
    const banco = supabaseAdmin();
    const { data, error } = await banco.rpc("premiado_lembretes_pegar", { p_limite: LOTE });
    if (error) throw error;
    const fila = (data ?? []) as { id: string; endpoint: string }[];
    if (fila.length === 0) return NextResponse.json({ ok: true, enviados: 0 });
    await Promise.all(Array.from({ length: JUNTOS }, async () => {
      while (Date.now() < fim) {
        const aparelho = fila.shift();
        if (!aparelho) return;
        ids[await enviarPush(aparelho.endpoint, chaves)].push(aparelho.id);
      }
    }));
    const guardou = await banco.rpc("premiado_lembretes_resultado", { p_ok: ids.ok, p_apagar: ids.apagar, p_falha: ids.falha });
    // Nenhum envio deu certo e algum falhou: é a chave ou o serviço, não o aparelho. Sobrou gente na fila: faltou tempo.
    problema = Boolean(guardou.error) || (ids.ok.length === 0 && ids.falha.length > 0) || fila.length > 0;
  } catch {
    problema = true;
  }
  if (problema) {
    await registrarFalha("rotina_respondeu_erro");
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true, enviados: ids.ok.length, apagados: ids.apagar.length, falharam: ids.falha.length });
}
