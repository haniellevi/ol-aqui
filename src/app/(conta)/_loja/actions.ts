"use server";
// Etapa P5b: troca a loja em que a pessoa está trabalhando (seletor no topo de Meus anúncios e Anunciar).
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { guardarLojaEscolhida } from "@/lib/dados/loja-ativa";

const DESTINOS = ["/minha-conta/anuncios", "/anunciar", "/minha-conta/loja"] as const;

export async function escolherLoja(form: FormData): Promise<void> {
  const id = String(form.get("loja") ?? "");
  const pedido = String(form.get("voltar") ?? "");
  const voltar = (DESTINOS as readonly string[]).includes(pedido) ? pedido : DESTINOS[0];
  if (!(await guardarLojaEscolhida(id))) redirect("/minha-conta/lojas?indisponivel=1");
  revalidatePath("/minha-conta/anuncios");
  revalidatePath("/anunciar");
  redirect(voltar);
}
