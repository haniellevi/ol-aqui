import { auth } from "@clerk/nextjs/server";
import { avisoTermos } from "@/lib/dados/paginas";
import { FaixaTermos } from "./faixa-termos";

// Lê no servidor se a pessoa logada tem versão nova dos termos para aceitar. Visitante: nada.
export async function AvisoTermos() {
  const aviso = await avisoTermos();
  if (!aviso) return null;
  const { userId } = await auth();
  return userId ? <FaixaTermos key={userId} conta={userId} aviso={aviso} /> : null;
}
