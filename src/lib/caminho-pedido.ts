import "server-only";
import { headers } from "next/headers";
import { enderecoEntrar, lugarDeVolta } from "@/lib/voltar-depois-de-entrar";

// O middleware põe o caminho da página pedida no cabeçalho x-caminho-pedido. Quem lê passa por
// caminhoInterno, então um cabeçalho forjado pela pessoa só leva a um caminho do próprio site.

/** Caminho da página pedida, ou null quando não há para onde voltar. */
export async function caminhoPedido(): Promise<string | null> {
  return lugarDeVolta((await headers()).get("x-caminho-pedido"));
}

/** Endereço do login que volta para a página pedida (só em página: o layout não roda de novo ao navegar). */
export async function entrarComVolta(): Promise<string> {
  return enderecoEntrar(await caminhoPedido());
}
