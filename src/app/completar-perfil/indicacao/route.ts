import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { caminhoInterno } from "@/lib/caminho-seguro";
import { contaEmExclusao } from "@/lib/conta-exclusao";
import { garantirPerfil } from "@/lib/perfil";
import { registrarIndicacao } from "@/lib/premiado/indicacao";
import { LINK_ENTRAR_PERFIL } from "@/lib/rotas";

/**
 * O endereço pode ser aberto direto, sem passar pela página: sem perfil, o banco responderia "invalida" e o cookie
 * seria apagado à toa. As conferências são as da página, na mesma ordem. Se algo falhar ou a conta estiver em
 * exclusão, nada é registrado, o cookie fica e a página, para onde a pessoa volta, decide o que mostrar.
 */
async function registrar(userId: string) {
  try {
    if (await contaEmExclusao(userId)) return;
    await garantirPerfil();
  } catch {
    console.warn("premiado-indicacao", "perfil", "não foi possível conferir a conta");
    return;
  }
  await registrarIndicacao(userId);
}

// Parada rápida do cadastro, só para quem chegou por um link de indicação: registra quem indicou e apaga o
// cookie, o que a página não pode fazer. Volta com indicacao=1 para a página não mandar de novo para cá.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (userId) await registrar(userId);
  const destino = caminhoInterno(req.nextUrl.searchParams.get("redirect_url")) ?? "/";
  return new NextResponse(null, {
    status: 307,
    headers: { Location: `${LINK_ENTRAR_PERFIL}?indicacao=1&redirect_url=${encodeURIComponent(destino)}`, "Cache-Control": "no-store" },
  });
}
