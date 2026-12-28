import { enderecoEntendido } from "@/components/busca/entender";

// Busca que entende, pedida pela tela depois que a busca comum já apareceu. Devolve o endereço com os
// filtros (categoria, estado, preço) ou destino null. Nunca dá erro para a tela: sem resposta, fica a busca comum.
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  const sp = {
    q,
    cidade: url.searchParams.get("cidade") ?? undefined,
    ordem: url.searchParams.get("ordem") ?? undefined,
    visualizacao: url.searchParams.get("visualizacao") ?? undefined,
  };
  const limpo = Object.fromEntries(Object.entries(sp).filter(([, v]) => v !== undefined));
  const destino = q ? await enderecoEntendido(limpo, q) : null;
  return Response.json({ destino }, { headers });
}
