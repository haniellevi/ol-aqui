import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { createClient as criar } from "@supabase/supabase-js";
import { criarFetchLeitura } from "./leitura";

/**
 * Cliente Supabase com a sessão do usuário do Clerk (integração "third-party auth").
 * O token do Clerk vai em cada requisição; o banco lê o id pelo 'sub' (public.usuario_id())
 * e as regras de RLS valem normalmente. Visitante sem login usa o papel anon.
 */
// A integração da Vercel pode criar a chave pública com um destes dois nomes.
const chavePublica =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Reutiliza o cliente por renderização, separando o acesso público do autenticado.
export const createClient = cache(async (acesso?: "publico") => {
  const apenasLeitura = process.env.CLOUDFLARE_SOMENTE_LEITURA === "1";
  return criar(process.env.NEXT_PUBLIC_SUPABASE_URL!, chavePublica!, {
    // Evita multiplicar consultas e esperas quando o banco está sobrecarregado.
    db: { retry: false },
    accessToken: apenasLeitura || acesso === "publico" ? async () => null : tokenDoClerk,
    ...(apenasLeitura ? { global: { fetch: criarFetchLeitura(process.env.NEXT_PUBLIC_SUPABASE_URL!, chavePublica!, Date.parse(process.env.CLOUDFLARE_LEITURA_EXPIRA ?? "")) } } : {}),
  });
});

/**
 * Token do Clerk, ou null (visitante sem login). Endereços que o middleware não cobre (ex.: um
 * /favicon.ico ou .png inexistente, que cai na página "não encontrada") fazem o auth() do Clerk
 * lançar erro; aí a consulta seguia como erro do banco ("Não foi possível carregar sua região").
 * Sem token, o banco usa o papel anon, que tem menos acesso, então tratar como visitante é seguro.
 */
const tokenDoClerk = cache(async (): Promise<string | null> => {
  try {
    return await (await auth()).getToken();
  } catch {
    return null;
  }
});
