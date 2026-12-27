import { NextResponse } from "next/server";
import { segredoModeracaoConfere } from "@/lib/moderacao-ia";
import { reconferirLojas } from "@/lib/verificacao-loja/reconferir";
import { registrarFalha } from "@/lib/falhas";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// Chamada todo dia pelo banco (pg_cron). Mesmo segredo da moderação por IA.
export async function POST(req: Request) {
  if (!segredoModeracaoConfere(req.headers.get("authorization"))) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    return NextResponse.json({ ok: true, ...await reconferirLojas() });
  } catch {
    await registrarFalha("rotina_respondeu_erro");
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
