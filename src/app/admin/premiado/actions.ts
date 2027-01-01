"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { exigirAdmin } from "@/lib/admin/auth";
import { apagarDaFila } from "@/lib/conta-exclusao";
import { traduzirErro } from "@/lib/erros";
import { registrarFalha } from "@/lib/falhas";
import { ehUuid } from "@/lib/formato";
import { quantosNumeros } from "@/lib/premiado/regras";

// Mercado Premiado. Quem pode e o que vale é o banco: as funções admin_premiado_* conferem o
// administrador, o período aberto e a loja, e registram cada mudança em logs_atividade.

type ErroBanco = { code?: string; message?: string };

// Mensagens que estas funções escrevem para a pessoa: período fechado, espera demais, registro que não existe e
// ganhador que mudou desde que a tela abriu.
// Só aqui: em outras telas, estes códigos trazem texto técnico do Postgres.
const ESCRITAS_NO_BANCO = new Set(["55000", "55P03", "P0002", "40001"]);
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

// ---------------------------------------------------------------------------
// Sorteio
// ---------------------------------------------------------------------------

const SEM_PERIODO = { erro: "Período não encontrado. Abra a página de novo." };

/** A data existe no calendário e veio como AAAA-MM-DD. */
function dataReal(data: string) {
  const dia = new Date(`${data}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(data) && !Number.isNaN(dia.getTime()) && dia.toISOString().startsWith(data);
}

export async function digitarResultado(_estado: unknown, form: FormData): Promise<{ ok?: string; erro?: string }> {
  const { supabase } = await exigirAdmin();
  try {
    const texto = (nome: string) => String(form.get(nome) ?? "").trim();
    const edicao = texto("edicao"), numero = texto("numero"), concurso = texto("concurso"), data = texto("data");
    if (!ehUuid(edicao)) return SEM_PERIODO;
    // A Caixa escreve o bilhete com 6 números; os de hoje começam com zero. Outro começo pode ser de outro sorteio.
    if (!/^0?\d{5}$/.test(numero)) return { erro: "Digite os 5 números do 1º prêmio, sem ponto. Se a Caixa mostrar 6, o primeiro precisa ser 0." };
    if (!/^\d{1,9}$/.test(concurso) || Number(concurso) < 1) return { erro: "Digite o número do concurso, só com números. Ex.: 6128." };
    if (!dataReal(data)) return { erro: "Escolha a data da extração." };
    const { error } = await supabase.rpc("admin_premiado_digitar_resultado", {
      p_edicao: edicao, p_concurso: Number(concurso), p_data: data, p_numero: numero.slice(-5),
      p_resultado_visto: JSON.parse(texto("visto") || "null"),
    });
    revalidatePath("/", "layout"); // também na recusa: a tela passa a mostrar o resultado que chegou
    if (error) return { erro: mensagem(error) };
    return { ok: "Resultado salvo. Confira o ganhador e confirme." };
  } catch (e) {
    unstable_rethrow(e);
    return { erro: "Não foi possível salvar o resultado. Tente novamente." };
  }
}

/** O resultado que a tela mostrava. O banco compara os três com o que está gravado. */
export type ResultadoVisto = { numero: string; concurso: number; data: string };
/** O que a pessoa leu na tela ao confirmar. `numero` nulo: ninguém concorria. */
export type SorteioVisto = { edicao: string; numero: string | null; resultado: ResultadoVisto };

/** Confirma o que a tela mostrou. Se o ganhador ou o resultado mudou desde então, o banco recusa e a tela se atualiza. */
export async function confirmarSorteio(_estado: unknown, visto: SorteioVisto): Promise<{ ok?: string; erro?: string }> {
  const { supabase } = await exigirAdmin();
  const cinco = (v: unknown) => typeof v === "string" && /^\d{5}$/.test(v);
  try {
    if (!ehUuid(visto?.edicao)) return SEM_PERIODO;
    if (!cinco(visto.resultado?.numero) || (visto.numero !== null && !cinco(visto.numero))) return { erro: "Atualize a página e confira o ganhador de novo." };
    const { data, error } = await supabase.rpc("admin_premiado_confirmar", {
      p_edicao: visto.edicao, p_numero_visto: visto.numero, p_resultado_visto: visto.resultado,
    });
    revalidatePath("/", "layout");
    if (error) return { erro: mensagem(error) };
    // Pode já ter sido confirmado por outra pessoa: o aviso fala do que está gravado, não do que esta tela pediu.
    return { ok: data === "sem_ganhador" ? "Sorteio encerrado sem ganhador." : "Sorteio confirmado. O ganhador gravado é o que aparece nesta tela." };
  } catch (e) {
    unstable_rethrow(e);
    return { erro: "Não foi possível confirmar. Atualize a página e veja se o sorteio já foi confirmado." };
  }
}

/**
 * Entrega do prêmio. Sem a autorização marcada, a foto não vai para o banco, e a que estiver lá sai. O arquivo da foto
 * trocada ou retirada já está na fila de limpeza quando o banco responde: aqui ele só é apagado na hora.
 */
export async function salvarEntrega(_estado: unknown, form: FormData): Promise<{ ok?: string; erro?: string }> {
  const { supabase } = await exigirAdmin();
  try {
    const edicao = String(form.get("edicao") ?? "");
    const autorizada = form.get("autorizada") !== null;
    const foto = autorizada ? String(form.get("foto_ganhador_url") ?? "").trim() : "";
    if (!ehUuid(edicao)) return SEM_PERIODO;
    if (foto && !/^https:\/\/\S+$/.test(foto)) return { erro: "O link da foto precisa começar com https://." };
    const { data, error } = await supabase.rpc("admin_premiado_entrega", {
      p_edicao: edicao, p_entregue: form.get("entregue") !== null, p_foto: foto || null, p_autorizada: autorizada,
    });
    if (error) return { erro: mensagem(error) };
    revalidatePath("/", "layout");
    if (data?.foto_retirada) {
      try {
        await apagarDaFila(data.foto_retirada);
      } catch (e) {
        console.error("foto do ganhador", e);
        await registrarFalha("limpeza_lixeira");
      }
    }
    return { ok: data?.foto_no_site ? "Entrega salva. A foto aparece no resultado." : "Entrega salva." };
  } catch (e) {
    unstable_rethrow(e);
    return { erro: "Não foi possível salvar a entrega. Tente novamente." };
  }
}
