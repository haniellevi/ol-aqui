import { NextResponse, type NextRequest } from "next/server";
import { ehUuid } from "@/lib/formato";
import { ehBot } from "@/lib/metricas/aparicoes";
import { COOKIE_APARELHO, COOKIE_INDICACAO, ESPERA_MAXIMA_MS, OPCOES_APARELHO, OPCOES_INDICACAO } from "@/lib/premiado/indicacao";
import { CODIGO_INDICACAO } from "@/lib/premiado/regras";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Link de indicação do Mercado Premiado (público). Guarda quem indicou e leva à página do programa.
// O destino é sempre um destes dois: nada do endereço recebido entra nele.
const PROGRAMA = "/mercado-premiado?convite=1";
const INICIO = "/";

function ir(destino: typeof PROGRAMA | typeof INICIO) {
  return new NextResponse(null, { status: 307, headers: { Location: destino, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}

/** Robô, prévia de mensagem, HEAD (o Next atende com este GET) ou navegador abrindo antes do toque. */
function semToque(req: NextRequest) {
  const h = req.headers;
  return req.method !== "GET" || ehBot(h.get("user-agent")) || h.has("next-router-prefetch")
    || /prefetch|preview/i.test(`${h.get("sec-purpose") ?? ""} ${h.get("purpose") ?? ""} ${h.get("x-purpose") ?? ""}`);
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ codigo: string }> }) {
  const codigo = (await params).codigo.toUpperCase();
  if (!CODIGO_INDICACAO.test(codigo)) return ir(INICIO);
  if (semToque(req)) return ir(PROGRAMA);

  // true: vale. false: não existe ou o programa está desligado. null: o banco não respondeu.
  let vale: boolean | null = null;
  try {
    const { data, error } = await supabaseAdmin().rpc("premiado_contar_clique", { p_codigo: codigo })
      .abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
    if (!error) vale = data === true;
    else console.warn("premiado-indicacao", "clique", error.code || "sem resposta");
  } catch {
    console.warn("premiado-indicacao", "clique", "sem resposta");
  }
  if (vale === false) return ir(INICIO);

  // Sem resposta do banco, só a indicação fica guardada (o cadastro confere de novo) e a pessoa vai para o início.
  // O cookie do aparelho dura um ano: não entra sem saber se o código existe e se o programa está ligado.
  const resposta = ir(vale ? PROGRAMA : INICIO);
  resposta.cookies.set(COOKIE_INDICACAO, codigo, OPCOES_INDICACAO);
  if (!vale) return resposta;
  const aparelho = req.cookies.get(COOKIE_APARELHO)?.value;
  resposta.cookies.set(COOKIE_APARELHO, ehUuid(aparelho) ? aparelho! : crypto.randomUUID(), OPCOES_APARELHO);
  return resposta;
}
