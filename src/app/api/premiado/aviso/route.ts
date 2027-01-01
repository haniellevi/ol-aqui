import { NextResponse } from "next/server";
import { ehUltimoDiaDaLista } from "@/lib/premiado/regras";
import { LINK_NUMEROS } from "@/lib/rotas";

export const dynamic = "force-dynamic";

// O texto da notificação do lembrete, buscado pelo aparelho (public/sw.js). Público de propósito: só olha a data, sem
// banco e sem saber quem pede.
export function GET() {
  return NextResponse.json({
    titulo: "Mercado Premiado",
    texto: ehUltimoDiaDaLista() ? "Último dia desta lista: pegue seu número da sorte." : "Hoje é dia de pegar seu número da sorte.",
    link: LINK_NUMEROS,
  }, { headers: { "Cache-Control": "no-store" } });
}
