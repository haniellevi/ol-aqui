import { sugestoesBusca, dentroDoLimiteSugestoes } from "@/lib/dados/sugestoes-busca";
import { SEM_SUGESTOES } from "@/lib/sugestoes-busca";
import { quemPergunta } from "@/components/busca/entender";

// Sugestões da busca do topo enquanto a pessoa digita (sem IA). Depende da cidade escolhida (cookie).
// Por visitante há um limite por minuto; passou dele, a resposta vem vazia e a busca normal segue.
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (!dentroDoLimiteSugestoes(await quemPergunta())) return Response.json(SEM_SUGESTOES, { headers });
  return Response.json(await sugestoesBusca(q), { headers });
}
