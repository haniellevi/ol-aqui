import { NextResponse } from "next/server";
import { registrarFalha } from "@/lib/falhas";
import { segredoModeracaoConfere } from "@/lib/moderacao-ia";
import { chavesPush, enviarPush, servicoDe, type Envio } from "@/lib/premiado/push";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Teto: 200 aparelhos por chamada, uma chamada a cada 5 minutos das 9h00 às 10h55, cerca de 4.800 por manhã. Quem passar
// disso fica só com o sino. Cada envio é um pedido para fora: o plano pago da Cloudflare deixa 10 mil por chamada, o
// gratuito só 50.
const LOTE = 200;
const JUNTOS = 6; // a Cloudflare abre no máximo 6 conexões por vez
const PRAZO_MS = 45_000; // a rotina do banco espera 60 segundos pela resposta
const FALHAS_DO_SERVICO = 3; // com tantas falhas e nenhum envio certo no lote, o problema é do serviço ou da chave

// Chamada pela rotina do banco (premiado_lembrete_disparar), com o mesmo segredo interno da moderação. O banco escolhe os
// aparelhos e já marca o dia neles: o que falhar aqui não é tentado de novo hoje.
export async function POST(req: Request) {
  if (!segredoModeracaoConfere(req.headers.get("authorization"))) return NextResponse.json({ ok: false }, { status: 401 });
  // Sem chave não se pega aparelho: pegar gastaria o envio do dia.
  const chaves = chavesPush();
  if (!chaves) return NextResponse.json({ ok: true, enviados: 0 });
  const fim = Date.now() + PRAZO_MS;
  // Por serviço (Google, Mozilla, Windows, Apple): a recusa de um não diz nada sobre os aparelhos do outro.
  const servicos = new Map<string, Record<Envio, string[]>>();
  const todos = (...tipos: Envio[]) => [...servicos.values()].flatMap((s) => tipos.flatMap((tipo) => s[tipo]));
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
        const envio = await enviarPush(aparelho.endpoint, chaves);
        const nome = servicoDe(aparelho.endpoint);
        const servico = servicos.get(nome) ?? { ok: [], apagar: [], recusado: [], fora: [] };
        servicos.set(nome, servico);
        servico[envio].push(aparelho.id);
      }
    }));
    const guardou = await banco.rpc("premiado_lembretes_resultado", {
      p_ok: todos("ok"),
      p_apagar: todos("apagar"),
      // Só conta contra o aparelho se o mesmo serviço aceitou outro agora.
      p_falha: [...servicos.values()].flatMap((s) => (s.ok.length > 0 ? s.recusado : [])),
    });
    const servicoParado = [...servicos.values()].some((s) => s.ok.length === 0 && s.recusado.length + s.fora.length >= FALHAS_DO_SERVICO);
    const nadaDeuCerto = todos("ok").length === 0 && todos("recusado", "fora").length > 0;
    // Sobrou gente na fila: faltou tempo.
    problema = Boolean(guardou.error) || servicoParado || nadaDeuCerto || fila.length > 0;
  } catch {
    problema = true;
  }
  if (problema) {
    await registrarFalha("rotina_respondeu_erro");
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true, enviados: todos("ok").length, apagados: todos("apagar").length, falharam: todos("recusado", "fora").length });
}
