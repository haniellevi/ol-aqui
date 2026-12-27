"use server";

import { revalidatePath } from "next/cache";
import { exigirTela } from "@/lib/admin/equipe";
import type { EstadoForm } from "@/lib/admin/estado";

/** Marca uma falha do cartão como resolvida (só administrador; a função do banco confere de novo). */
export async function resolverFalha(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  const { supabase } = await exigirTela("hoje");
  const tipo = String(form.get("tipo") ?? "").slice(0, 40);
  const dia = String(form.get("dia") ?? "");
  if (!/^[a-z_]{3,40}$/.test(tipo) || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return { erro: "Falha inválida." };
  const { error } = await supabase.rpc("admin_resolver_falha", { p_tipo: tipo, p_dia: dia });
  if (error) return { erro: "Não consegui marcar agora. Tente de novo." };
  revalidatePath("/admin/hoje");
  return { ok: "Falha marcada como resolvida." };
}
