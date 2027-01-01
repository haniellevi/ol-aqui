import "server-only";
import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { ipDoNavegador } from "@/lib/admin/equipe";
import { ehUuid } from "@/lib/formato";
import { CODIGO_INDICACAO } from "@/lib/premiado/regras";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Mercado Premiado, indicação. O link /i/<código> guarda quem indicou num cookie; o cadastro registra.
// O banco decide se vale (premiado_registrar_indicacao). Código, aparelho e internet nunca vão para o registro
// de erros: só o código do erro do banco.

export const COOKIE_INDICACAO = "mdr_indicacao";
export const COOKIE_APARELHO = "mdr_aparelho";

const DIA_S = 60 * 60 * 24;
const comum = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" } as const;
export const OPCOES_INDICACAO = { ...comum, maxAge: 30 * DIA_S };
export const OPCOES_APARELHO = { ...comum, maxAge: 365 * DIA_S };

/** O Premiado nunca segura a pessoa por mais que isto. */
export const ESPERA_MAXIMA_MS = 3000;

function avisar(onde: string, erro?: { code?: string } | null, motivo = "sem resposta") {
  console.warn("premiado-indicacao", onde, erro?.code || motivo);
}

/**
 * Internet de quem está no site, ou null. Primeiro o endereço que a Cloudflare escreve: o começo do
 * x-forwarded-for, que ipDoNavegador lê, pode vir inventado pelo próprio navegador.
 */
async function internetDaPessoa(): Promise<string | null> {
  const ip = (await headers()).get("cf-connecting-ip")?.trim() || (await ipDoNavegador());
  return ip && isIP(ip) && !ip.includes("%") ? ip : null; // o banco recusa endereço com "%"
}

/** O navegador tem uma indicação guardada? */
export async function temIndicacao(): Promise<boolean> {
  return (await cookies()).has(COOKIE_INDICACAO);
}

/**
 * Registra a indicação guardada no cookie para esta conta, que já precisa ter perfil. Nunca lança. Chamar de
 * novo não muda nada no banco. Com resposta final, apaga o cookie; com erro (55P03 é só espera), ele fica para
 * a próxima visita. Página não apaga cookie: por isso o cadastro chama pela rota completar-perfil/indicacao.
 */
export async function registrarIndicacao(userId: string): Promise<void> {
  try {
    const guardados = await cookies();
    const codigo = guardados.get(COOKIE_INDICACAO)?.value;
    if (codigo === undefined) return;
    if (CODIGO_INDICACAO.test(codigo)) {
      const aparelho = guardados.get(COOKIE_APARELHO)?.value;
      const { data, error } = await supabaseAdmin().rpc("premiado_registrar_indicacao", {
        p_usuario: userId, p_codigo: codigo, p_aparelho: ehUuid(aparelho) ? aparelho : null, p_ip: await internetDaPessoa(),
      }).abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
      if (error || typeof data !== "string") return avisar("registrar", error);
    }
    guardados.delete(COOKIE_INDICACAO);
  } catch {
    avisar("registrar");
  }
}

/**
 * Grava o aparelho e a internet da pessoa logada, que o banco compara com os de quem ela indicar. Cria o cookie
 * do aparelho se faltar. Nunca lança: `false` = não gravou. Só em ação do servidor ou rota, porque página não
 * grava cookie.
 */
export async function marcarOrigem(userId: string): Promise<boolean> {
  try {
    const guardados = await cookies();
    let aparelho = guardados.get(COOKIE_APARELHO)?.value;
    if (!ehUuid(aparelho)) {
      aparelho = crypto.randomUUID();
      guardados.set(COOKIE_APARELHO, aparelho, OPCOES_APARELHO);
    }
    const internet = await internetDaPessoa();
    // O link sai assim mesmo, mas sem a comparação de internet com a do amigo: se for sempre, o servidor mudou.
    if (!internet) avisar("internet", null, "endereço ausente ou inválido");
    const { error: semOrigem } = await supabaseAdmin().rpc("premiado_marcar_origem", {
      p_usuario: userId, p_aparelho: aparelho, p_ip: internet,
    }).abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
    if (semOrigem) avisar("origem", semOrigem);
    return !semOrigem;
  } catch {
    avisar("origem");
    return false;
  }
}

/**
 * O único jeito de o site obter o código da pessoa logada (userId é o da sessão). Grava antes a origem dela:
 * sem origem, sem link. Nulo também com o programa desligado ou para quem não participa.
 */
export async function codigoParaCompartilhar(userId: string): Promise<string | null> {
  if (!(await marcarOrigem(userId))) return null;
  try {
    const { data, error } = await (await createClient()).rpc("premiado_meu_codigo").abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
    if (error) avisar("codigo", error);
    return typeof data === "string" && CODIGO_INDICACAO.test(data) ? data : null;
  } catch {
    avisar("compartilhar");
    return null;
  }
}
