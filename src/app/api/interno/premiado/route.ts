import { NextResponse } from "next/server";
import { registrarFalha } from "@/lib/falhas";
import { segredoModeracaoConfere } from "@/lib/moderacao-ia";
import { primeiraExtracaoDepois, type Busca } from "@/lib/premiado/loteria";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Chamada pela rotina do banco (premiado_disparar), com o mesmo segredo interno da moderação. Busca na Caixa o
// resultado das listas que já fecharam. Só guarda: quem confirma o ganhador é o administrador, no painel.
// A Caixa fora do ar não é erro da rota: fica anotado no período e o painel mostra. Erro do nosso banco é.
export async function POST(req: Request) {
  if (!segredoModeracaoConfere(req.headers.get("authorization"))) return NextResponse.json({ ok: false }, { status: 401 });
  const contagem = { guardados: 0, esperando: 0, falharam: 0 };
  let erroDoBanco = false;
  try {
    const banco = supabaseAdmin();
    const { data, error } = await banco.rpc("premiado_esperando_resultado");
    if (error) throw error;
    // Todas as regiões fecham na mesma sexta: uma busca serve para todas.
    const buscas = new Map<string, Busca>();
    for (const { edicao_id, sexta } of (data ?? []) as { edicao_id: string; sexta: string }[]) {
      const busca = buscas.get(sexta) ?? await primeiraExtracaoDepois(sexta);
      buscas.set(sexta, busca);
      if (busca.situacao === "achou") {
        const { concurso, data: dia, numero } = busca.extracao;
        const guardou = await banco.rpc("premiado_guardar_resultado", { p_edicao: edicao_id, p_concurso: concurso, p_data: dia, p_numero: numero });
        if (guardou.error) { erroDoBanco = true; continue; }
        if (guardou.data === true) { contagem.guardados++; continue; }
      }
      // Achou e o banco não guardou também conta como falha: alguém precisa olhar.
      const falhou = busca.situacao !== "ainda_nao";
      const anotou = await banco.rpc("premiado_anotar_busca", { p_edicao: edicao_id, p_falhou: falhou });
      if (anotou.error) erroDoBanco = true;
      contagem[falhou ? "falharam" : "esperando"]++;
    }
  } catch {
    erroDoBanco = true;
  }
  if (erroDoBanco) {
    await registrarFalha("rotina_respondeu_erro");
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true, ...contagem });
}
