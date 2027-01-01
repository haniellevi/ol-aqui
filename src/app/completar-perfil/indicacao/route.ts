import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { caminhoInterno } from "@/lib/caminho-seguro";
import { registrarIndicacao } from "@/lib/premiado/indicacao";
import { LINK_ENTRAR_PERFIL } from "@/lib/rotas";

// Parada rápida do cadastro, só para quem chegou por um link de indicação: registra quem indicou e apaga o
// cookie, o que a página não pode fazer. Volta com indicacao=1 para a página não mandar de novo para cá.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (userId) await registrarIndicacao(userId);
  const destino = caminhoInterno(req.nextUrl.searchParams.get("redirect_url")) ?? "/";
  return new NextResponse(null, {
    status: 307,
    headers: { Location: `${LINK_ENTRAR_PERFIL}?indicacao=1&redirect_url=${encodeURIComponent(destino)}`, "Cache-Control": "no-store" },
  });
}
