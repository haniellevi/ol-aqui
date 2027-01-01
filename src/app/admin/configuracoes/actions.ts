"use server";

import { revalidatePath } from "next/cache";
import { telefoneComercialDigitado } from "@/lib/formato";
import { exigirAdmin, exigirSuperAdmin } from "@/lib/admin/auth";
import { CHAVES_DE_MODELO, CHAVES_DE_PLANO, CHAVES_SO_ADMIN_PRINCIPAL, INTEIROS_DA_CHAVE, maximoAkiLojista, OPCOES_FIXAS, TEXTOS_OBRIGATORIOS, tipoDaChave, valorDoForm } from "@/lib/admin/config";
import { inteiro } from "@/lib/admin/formato";
import { configSalvavel, permiteExcecaoRegional } from "@/lib/admin/config-visibilidade";
import { AVISO_PAGINA_PUBLICA, PAGINA_PUBLICA_PRONTA } from "@/lib/premiado/regras";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { EstadoForm } from "@/lib/admin/estado";

export async function salvarConfig(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const id = String(form.get("id"));
    const { data: atual, error: erroLeitura } = await supabase.from("configuracoes").select("chave, valor, microrregiao_id").eq("id", id).single();
    if (erroLeitura || !atual) return { erro: "Não foi possível abrir esta configuração." };
    if (!configSalvavel(atual.chave, atual.microrregiao_id !== null)) return { erro: "Este ajuste não é editado aqui. Abra a área correspondente nas configurações." };
    if (CHAVES_SO_ADMIN_PRINCIPAL.has(atual.chave)) {
      // Ambiente de pagamento e acesso a documentos: só o administrador principal. O gatilho no banco é a proteção de verdade.
      try {
        await exigirSuperAdmin();
      } catch {
        return { erro: "Só o administrador principal pode alterar este ajuste." };
      }
    }
    // Quem lê a versão da tela manda de volta; se outra pessoa salvou antes, nada é gravado.
    const versao = String(form.get("versao") ?? "");
    if (!versao) return { erro: "Atualize a página e tente de novo." };
    const valor = valorDaConfig(atual.chave, atual.valor, form);
    const recusa = await valorForaDaLista(supabase, atual.chave, valor);
    if (recusa) return { erro: recusa };
    const { data: gravado, error } = await supabase
      .from("configuracoes")
      .update({ valor, atualizado_em: new Date().toISOString(), atualizado_por: userId })
      .eq("id", id)
      .eq("atualizado_em", versao)
      .select("id")
      .maybeSingle();
    if (error) return { erro: error.message };
    if (!gravado) return { erro: "Outra pessoa mudou este ajuste agora há pouco. Atualize a página." };
    revalidatePath("/", "layout");
    return { ok: (await avisoDoPremiado(supabase, atual.chave, valor, atual.microrregiao_id)) ?? "Salvo." };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Erro ao salvar." };
  }
}

/** Cria uma exceção da configuração para uma microrregião (ex.: preço de lançamento em Corrente). */
export async function criarExcecao(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const chave = String(form.get("chave"));
    const microrregiao_id = String(form.get("microrregiao_id") ?? "");
    if (!microrregiao_id) return { erro: "Escolha a região." };
    if (!permiteExcecaoRegional(chave) || !configSalvavel(chave, true)) return { erro: "Este ajuste não admite uma exceção regional neste formulário." };
    const { data: base, error: erroBase } = await supabase.from("configuracoes").select("grupo, descricao, publico, valor").eq("chave", chave).is("microrregiao_id", null).single();
    if (erroBase || !base) return { erro: "Configuração não encontrada." };
    const valor = valorDaConfig(chave, base.valor, form);
    const recusa = await valorForaDaLista(supabase, chave, valor);
    if (recusa) return { erro: recusa };
    const { error } = await supabase
      .from("configuracoes")
      .insert({ chave, microrregiao_id, valor, grupo: base?.grupo, descricao: base?.descricao, publico: base?.publico, atualizado_por: userId });
    if (error) return { erro: error.code === "23505" ? "Essa região já tem uma exceção para esta configuração." : error.message };
    revalidatePath("/", "layout");
    return { ok: (await avisoDoPremiado(supabase, chave, valor, microrregiao_id)) ?? "Exceção criada para a região." };
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Erro ao criar." };
  }
}

export async function removerExcecao(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirAdmin();
  const id = String(form.get("id"));
  const falhou = { erro: "Não foi possível remover a exceção. Atualize a página e tente de novo." };
  const { data: atual, error: erroLeitura } = await supabase.from("configuracoes").select("id, chave").eq("id", id).not("microrregiao_id", "is", null).maybeSingle();
  if (erroLeitura || !atual) return falhou;
  if (atual.chave === "premiado.ligado" && !PAGINA_PUBLICA_PRONTA) {
    // Sem a exceção vale o geral: se ele estiver ligado, remover ligaria a região.
    const { data: geral, error: erroGeral } = await supabase.from("configuracoes").select("valor").eq("chave", atual.chave).is("microrregiao_id", null).maybeSingle();
    if (erroGeral) return falhou;
    if (geral?.valor === true) return { erro: AVISO_PAGINA_PUBLICA };
  }
  const { data, error } = await supabase.from("configuracoes").delete()
    .eq("id", id).not("microrregiao_id", "is", null).select("id").maybeSingle();
  if (error || !data) return falhou;
  revalidatePath("/", "layout");
  return { ok: "A região voltou a usar o valor geral." };
}

/** Ligar e desligar o Mercado Premiado numa região diz o que mudou e onde; os outros ajustes usam a frase comum. */
async function avisoDoPremiado(supabase: SupabaseClient, chave: string, valor: unknown, regiao: string | null): Promise<string | null> {
  if (chave !== "premiado.ligado" || !regiao) return null;
  const { data } = await supabase.from("microrregioes").select("nome").eq("id", regiao).maybeSingle();
  return `Mercado Premiado ${valor === true ? "ligado" : "desligado"} ${data?.nome ? `em ${data.nome}` : "nesta região"}.`;
}

function valorDaConfig(chave: string, atual: unknown, form: FormData): unknown {
  // Os dias da semana chegam um por caixa marcada; os outros campos mandam um valor só.
  const texto = form.getAll("valor").map(String).join("\n");
  if (chave !== "contato.whatsapp_suporte") return valorDoForm(tipoDaChave(chave, atual), texto);
  if (!texto.trim()) return null;
  const numero = telefoneComercialDigitado(texto);
  if (!numero) throw new Error("Informe o WhatsApp do suporte com DDD.");
  return numero;
}

/** Recusa valores fora das opções permitidas (a tela usa lista de escolha, mas o servidor confere de novo). */
async function valorForaDaLista(supabase: SupabaseClient, chave: string, valor: unknown): Promise<string | null> {
  if (chave === "premiado.ligado" && valor === true && !PAGINA_PUBLICA_PRONTA) return AVISO_PAGINA_PUBLICA;
  const teto = maximoAkiLojista(chave);
  if (teto !== undefined) {
    // O mesmo teto que o banco aplica (aki_limite_configurado): acima dele o valor seria cortado sem aviso.
    if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < 0) return "Informe um número inteiro, zero ou mais.";
    if (valor > teto) return `Informe um número de zero a ${inteiro(teto)}.`;
  }
  const regra = INTEIROS_DA_CHAVE[chave];
  if (regra) {
    if (typeof valor !== "number" || !Number.isSafeInteger(valor) || valor < regra.minimo) return regra.minimo === 0 ? "Informe um número inteiro, zero ou mais." : `Informe um número inteiro, ${regra.minimo} ou mais.`;
    if (regra.maximo !== undefined && valor > regra.maximo) return `Informe um número de ${regra.minimo} a ${inteiro(regra.maximo)}.`;
  }
  if (TEXTOS_OBRIGATORIOS.has(chave) && (typeof valor !== "string" || valor === "")) return "Este campo não pode ficar vazio.";
  const fixas = OPCOES_FIXAS[chave];
  if (fixas) return fixas.some((o) => o.valor === valor) ? null : "Escolha uma das opções da lista.";
  if (CHAVES_DE_PLANO.has(chave)) {
    if (valor === "promocional") return "Escolha um plano da lista.";
    const { data } = await supabase.from("planos").select("codigo").eq("codigo", String(valor)).maybeSingle();
    return data ? null : "Esse plano não existe.";
  }
  if (CHAVES_DE_MODELO.has(chave)) {
    const { data } = await supabase.from("robo_modelos").select("modelo").eq("modelo", String(valor)).eq("ativo", true).limit(1);
    return data && data.length > 0 ? null : "Esse modelo não está ativo no catálogo do robô.";
  }
  return null;
}
