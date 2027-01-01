"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { exigirAdmin } from "@/lib/admin/auth";
import { traduzirErro } from "@/lib/erros";
import { ehUuid } from "@/lib/formato";
import { quantosNumeros } from "@/lib/premiado/regras";

// Mercado Premiado. Quem pode e o que vale é o banco: as funções admin_premiado_* conferem o
// administrador, o período aberto e a loja, e registram cada mudança em logs_atividade.

type ErroBanco = { code?: string; message?: string };

// Mensagens que estas funções escrevem para a pessoa: período fechado, espera demais e registro que não existe.
// Só aqui: em outras telas, estes códigos trazem texto técnico do Postgres.
const ESCRITAS_NO_BANCO = new Set(["55000", "55P03", "P0002"]);
const mensagem = (e: ErroBanco) =>
  e.code && ESCRITAS_NO_BANCO.has(e.code) && e.message ? e.message : traduzirErro(e).mensagem;

export async function salvarPremio(_estado: unknown, form: FormData): Promise<{ ok?: string; erro?: string }> {
  const { supabase } = await exigirAdmin();
  try {
    const texto = (nome: string) => String(form.get(nome) ?? "").trim();
    const regiao = texto("regiao");
    const sabado = texto("sabado");
    const titulo = texto("titulo");
    const foto = texto("premio_foto_url");
    const loja = texto("loja");
    if (!ehUuid(regiao)) return { erro: "Escolha a região." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sabado)) return { erro: "Abra a página de novo para ver o período atual." };
    if (!titulo) return { erro: "Escreva o nome do prêmio." };
    if (foto && !/^https:\/\/\S+$/.test(foto)) return { erro: "O link da foto precisa começar com https://." };
    if (loja && !ehUuid(loja)) return { erro: "Escolha a loja na lista." };
    const { error } = await supabase.rpc("admin_premiado_salvar_premio", {
      p_regiao: regiao, p_sabado: sabado, p_titulo: titulo, p_texto: texto("texto") || null,
      p_foto_url: foto || null, p_loja_id: loja || null,
    });
    if (error) return { erro: mensagem(error) };
    revalidatePath("/", "layout");
    return { ok: "Prêmio salvo." };
  } catch (e) {
    unstable_rethrow(e);
    return { erro: "Não foi possível salvar o prêmio. Tente novamente." };
  }
}

/** `atencao`: foi aprovada, mas alguém ficou sem número. `numeros`: o que cada um tem agora por esta indicação. */
export type RetornoDecisao = {
  ok?: string; atencao?: string; erro?: string; encerrada?: boolean;
  numeros?: { indicador: number; indicado: number; valendo: boolean };
};

/**
 * Aprova ou recusa uma indicação. `encerrada` = já está decidida, os botões saem da tela.
 * Não recarrega a lista de propósito: o item sumiria antes de a pessoa ler o que aconteceu.
 */
export async function decidirIndicacao(id: string, aprovar: boolean, motivo: string): Promise<RetornoDecisao> {
  const { supabase } = await exigirAdmin();
  try {
    if (!ehUuid(id)) return { erro: "Indicação não encontrada." };
    if (typeof aprovar !== "boolean") return { erro: "Escolha aprovar ou recusar." };
    const { data, error } = await supabase.rpc("admin_premiado_decidir", {
      p_id: id, p_aprovar: aprovar, p_motivo: String(motivo ?? "").trim().slice(0, 300) || null,
    });
    if (error) return { erro: mensagem(error) };
    const { estado, numeros_indicador: indicador, numeros_indicado: indicado } = data as { estado: string; numeros_indicador: number; numeros_indicado: number };
    const fim = { encerrada: true, numeros: { indicador, indicado, valendo: estado === "valendo" } };
    if (!aprovar) return { ...fim, ok: "Indicação recusada. Os números dela não valem." };
    if (estado === "valendo") {
      if (!indicador && !indicado) return { ...fim, atencao: "Indicação aprovada, mas ninguém ganhou número." };
      const conta = `Quem indicou: ${quantosNumeros(indicador)}. O amigo: ${quantosNumeros(indicado)}.`;
      if (indicador && indicado) return { ...fim, ok: `Indicação aprovada. ${conta}` };
      return { ...fim, atencao: `Indicação aprovada, mas ${indicador ? "o amigo" : "quem indicou"} ficou sem número. ${conta}` };
    }
    return {
      ...fim,
      erro: "A indicação terminou recusada e ninguém ganhou número: o WhatsApp do amigo já foi usado em outra conta ou ele não pode participar.",
    };
  } catch (e) {
    unstable_rethrow(e);
    return { erro: "Não foi possível confirmar a decisão. Atualize a página e confira a lista." };
  }
}
