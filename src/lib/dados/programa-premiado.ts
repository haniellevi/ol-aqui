import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { lerResumoPremiado, type ResumoPremiado } from "@/lib/dados/premiado";
import { regiaoAtual } from "@/lib/dados/regiao";
import { seguro } from "@/lib/dados/seguro";
import { createClient } from "@/lib/supabase/server";

export type ProgramaPremiado = {
  /** "falha" não é "desligado": a página pede para tentar de novo. */
  situacao: "ligado" | "desligado" | "falha";
  regiao: { id: string; nome: string | null } | null;
  /** Só com o programa ligado: desligado, o banco não conta prêmio, data nem sorteio. */
  resumo: ResumoPremiado | null;
  logado: boolean;
  /** Desligado, mas quem abriu é da equipe: vê a página inteira antes de ligar. */
  previa: boolean;
};

/** Só o perfil. Loja e plano não entram aqui: se eles falham, a página abre do mesmo jeito. */
async function meuPerfil(): Promise<{ microrregiao_id: string | null; e_admin: boolean } | null> {
  const { data, error } = await (await createClient()).rpc("meu_perfil");
  if (error) throw new Error("Não foi possível carregar sua conta.");
  return (Array.isArray(data) ? data[0] : data) ?? null;
}

async function nomeDaRegiao(id: string): Promise<string | null> {
  const { data } = await (await createClient()).from("microrregioes").select("nome").eq("id", id).maybeSingle<{ nome: string }>();
  return data?.nome ?? null;
}

/** O Mercado Premiado para quem abriu a página: com conta, na região do perfil; visitante, na que ele está vendo. */
export const programaPremiado = cache(async (): Promise<ProgramaPremiado> => {
  const logado = !!(await auth()).userId;
  return seguro(async () => {
    const perfil = logado ? await meuPerfil() : null;
    const atual = perfil?.microrregiao_id ? null : await regiaoAtual();
    const id = perfil?.microrregiao_id || atual?.id;
    const [resumo, nome] = id
      ? await Promise.all([lerResumoPremiado(id), atual ? atual.nome : seguro(() => nomeDaRegiao(id), null)])
      : [null, null];
    const regiao = id ? { id, nome } : null;
    if (id && !resumo) return { situacao: "falha", regiao, resumo: null, logado, previa: false };
    const ligado = !!resumo?.ligado;
    return { situacao: ligado ? "ligado" : "desligado", regiao, resumo: ligado ? resumo : null, logado, previa: !ligado && perfil?.e_admin === true };
  }, { situacao: "falha", regiao: null, resumo: null, logado, previa: false });
});
