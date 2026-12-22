import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type Gratuidade = {
  microrregiao_id: string;
  inicio: string;
  fim: string;
  plano_codigo: string;
};

// A política pública só expõe campanhas vigentes. Até o administrador vê a página como visitante.
export const gratuidadeRegional = cache(async (regiao: string): Promise<Gratuidade | null> => {
  const db = await createClient("publico");
  const { data, error } = await db.from("campanhas_gratuidade")
    .select("microrregiao_id,inicio,fim,plano_codigo")
    .eq("microrregiao_id", regiao)
    .eq("ativa", true)
    .maybeSingle<Gratuidade>();
  if (error) throw new Error("Não foi possível consultar a gratuidade desta região.");
  return data;
});

// O banco identifica a loja pelo titular. A cidade de navegação não altera os direitos da conta.
export const minhaGratuidade = cache(async (): Promise<Gratuidade | null> => {
  const { data, error } = await (await createClient()).rpc("minha_gratuidade").maybeSingle<Gratuidade>();
  if (error) throw new Error("Não foi possível consultar a gratuidade da sua loja.");
  return data;
});
