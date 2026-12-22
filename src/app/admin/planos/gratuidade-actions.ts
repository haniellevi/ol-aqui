"use server";

import { revalidatePath } from "next/cache";
import { exigirSuperAdmin } from "@/lib/admin/auth";
import type { EstadoForm } from "@/lib/admin/estado";
import { duracaoGratuita } from "@/lib/admin/gratuidade";
import { hojeFortaleza } from "@/lib/admin/relatorios";
import { ehUuid } from "@/lib/formato";

export async function salvarGratuidade(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  let supabase;
  try {
    ({ supabase } = await exigirSuperAdmin());
  } catch {
    return { erro: "Somente o administrador principal pode gerenciar a gratuidade." };
  }
  const regiao = String(form.get("regiao") ?? "");
  const inicio = String(form.get("inicio") ?? "");
  const fim = String(form.get("fim") ?? "");
  const plano = String(form.get("plano") ?? "").trim();
  const acao = form.get("acao");
  if (!ehUuid(regiao) || !plano || plano.length > 60) return { erro: "Escolha a região e o plano." };
  if (acao !== "ativar" && acao !== "pausar") return { erro: "Confira a ação desejada." };
  if (!duracaoGratuita(inicio, fim)) return { erro: "Confira as datas de início e fim." };
  const ativa = acao === "ativar";
  if (ativa && fim < hojeFortaleza()) return { erro: "A data final já passou." };
  if (form.get("confirmar") !== "on") return { erro: "Confirme a mudança antes de salvar." };

  try {
    const { error } = await supabase.rpc("configurar_gratuidade", {
      p_regiao: regiao, p_inicio: inicio, p_fim: fim, p_plano: plano, p_ativa: ativa,
    });
    if (error?.code === "22023") return { erro: error.message };
    if (error) return { erro: "Não foi possível salvar a gratuidade. Atualize e confira a região." };
  } catch {
    return { erro: "Não foi possível confirmar a mudança. Atualize antes de tentar de novo." };
  }
  revalidatePath("/admin/planos");
  revalidatePath("/planos");
  revalidatePath("/minha-conta", "layout");
  revalidatePath("/radar");
  return { ok: !ativa ? "Gratuidade pausada." : inicio > hojeFortaleza() ? "Gratuidade agendada." : "Gratuidade em vigor." };
}
