"use server";

import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { urlAbsoluta } from "@/lib/formato";
import { codigoParaCompartilhar, marcarOrigem } from "@/lib/premiado/indicacao";
import { LINK_NUMEROS } from "@/lib/rotas";
import { createClient } from "@/lib/supabase/server";

// Mercado Premiado: o que a pessoa faz na tela Meus números. Quem decide é o banco. Nada aqui lança para a tela.

const TENTE = "Não conseguimos pegar seu número agora. Tente de novo.";
// As respostas de premiado_capturar() que não trazem número.
const RECADO: Record<string, string> = {
  fora_do_dia: "Hoje não é dia de pegar número.",
  desligado: "O Mercado Premiado não está recebendo participações agora.",
  sem_whatsapp: "Confirme seu WhatsApp para pegar número.",
  nao_participa: "Esta conta não participa do sorteio.",
  esgotado: "Não dá para pegar mais números nesta lista. A próxima começa do zero depois que ela fechar.",
};

/** Pega o número do dia. Com mais de um por dia, eles vêm separados por vírgula. `erro`: falhou de verdade. */
export async function pegarNumero(): Promise<{ ok: true; numero: string } | { ok: false; aviso: string; erro?: true }> {
  try {
    const { userId } = await auth();
    if (!userId) return { ok: false, erro: true, aviso: "Sua sessão terminou. Entre na conta para continuar." };
    // A origem serve para comparar com a de quem a pessoa indicar. Sem ela, o número sai do mesmo jeito.
    const [{ data, error }] = await Promise.all([
      (await createClient()).rpc("premiado_capturar"),
      marcarOrigem(userId).catch(() => false),
    ]);
    const r: { resultado?: unknown; numero?: unknown } | undefined = Array.isArray(data) ? data[0] : undefined;
    const numero = typeof r?.numero === "string" && r.numero ? r.numero : null;
    const resultado = typeof r?.resultado === "string" ? r.resultado : "";
    const comNumero = resultado === "pegou" || resultado === "ja_pegou";
    if (error || (comNumero ? !numero : !Object.hasOwn(RECADO, resultado))) return { ok: false, erro: true, aviso: TENTE };
    // Desligado: a tela deixaria de existir e levaria o recado junto.
    if (resultado !== "desligado") {
      revalidatePath(LINK_NUMEROS);
      revalidatePath("/minha-conta");
    }
    if (!comNumero || !numero) return { ok: false, aviso: RECADO[resultado] };
    if (resultado === "pegou") return { ok: true, numero };
    return { ok: false, aviso: `Você já pegou ${numero.includes(",") ? "os números" : "o número"} de hoje: ${numero}.` };
  } catch {
    return { ok: false, erro: true, aviso: TENTE };
  }
}

/** O link de convite da pessoa. Chamada quando a tela abre: o botão de compartilhar não pode esperar o servidor. */
export async function linkDeIndicacao(): Promise<{ ok: true; url: string } | { ok: false; motivo: "whatsapp" | "tentar" }> {
  try {
    const { userId } = await auth();
    if (!userId) return { ok: false, motivo: "tentar" };
    const codigo = await codigoParaCompartilhar(userId);
    if (codigo) return { ok: true, url: urlAbsoluta(`/i/${codigo}`) };
    const conta = await meuPerfilEVitrine();
    return { ok: false, motivo: conta && !conta.perfil.whatsapp_verificado_em ? "whatsapp" : "tentar" };
  } catch {
    return { ok: false, motivo: "tentar" };
  }
}

/** Guarda que o aviso "Você ganhou" já apareceu. `false` = não guardou; o sino tenta na próxima leitura. */
export async function marcarNumerosVistos(): Promise<boolean> {
  try {
    const { userId } = await auth();
    if (!userId) return false;
    const { error } = await (await createClient()).rpc("premiado_marcar_vistos");
    return !error;
  } catch {
    return false;
  }
}

// Lembrete no aparelho. `endpoint` é o endereço que o navegador deu; quem confere se ele presta é o banco.
async function aparelho(funcao: "premiado_salvar_aparelho" | "premiado_tirar_aparelho" | "premiado_aparelho_ligado", endpoint: string) {
  try {
    const { userId } = await auth();
    if (!userId || typeof endpoint !== "string") return null;
    const { data, error } = await (await createClient()).rpc(funcao, { p_endpoint: endpoint });
    return error ? null : { data: data as unknown };
  } catch {
    return null;
  }
}

/** Guarda o aparelho para receber o lembrete. `false` = não guardou. */
export async function ligarLembrete(endpoint: string): Promise<boolean> {
  return (await aparelho("premiado_salvar_aparelho", endpoint)) !== null;
}

/** Tira o aparelho. `false` = não deu para tirar, ele continua recebendo. */
export async function desligarLembrete(endpoint: string): Promise<boolean> {
  return (await aparelho("premiado_tirar_aparelho", endpoint)) !== null;
}

/** Este aparelho recebe o lembrete desta conta? Sem certeza, `false`. */
export async function lembreteLigado(endpoint: string): Promise<boolean> {
  return (await aparelho("premiado_aparelho_ligado", endpoint))?.data === true;
}
