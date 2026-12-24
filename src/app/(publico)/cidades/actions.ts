"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { COOKIE_CIDADE } from "@/lib/dados/regiao";
import { seguro } from "@/lib/dados/seguro";
import { ehUuid } from "@/lib/formato";
import { linkCidades, retornoCidade } from "@/lib/cidades";

export async function escolherCidade(form: FormData) {
  const regional = form.has("regiao");
  const id = String(form.get(regional ? "regiao" : "cidade") ?? "");
  const voltar = retornoCidade(String(form.get("voltar") ?? ""), "voltar");
  if (!ehUuid(id) || (regional && form.has("cidade"))) redirect(linkCidades(voltar, "1"));
  const leitura = await seguro(async () => {
    const db = await createClient("publico");
    const consulta = db.from("cidades").select("id,microrregioes!inner(ativa)")
      .eq(regional ? "microrregiao_id" : "id", id).eq("ativa", true).eq("microrregioes.ativa", true);
    return (regional ? consulta.limit(1) : consulta).maybeSingle();
  }, null);
  if (!leitura || leitura.error) redirect(linkCidades(voltar, "troca"));
  if (!leitura.data) redirect(linkCidades(voltar, "1"));
  (await cookies()).set(COOKIE_CIDADE, regional ? `regiao:${id}` : id, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect(retornoCidade(voltar));
}
