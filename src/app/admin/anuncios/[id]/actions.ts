"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { exigirTela } from "@/lib/admin/equipe";
import { traduzirErro } from "@/lib/erros";
import { ehUuid } from "@/lib/formato";
import { LINK_ADMIN_ANUNCIOS, linkAdminAnuncio } from "@/lib/rotas";
import type { StatusAnuncio } from "@/lib/tipos";
import { origemAnuncio, voltarAnuncios } from "../origem";
import { urlPasso } from "@/components/anunciar/passos";

function aviso(id: string, form: FormData, chave: "erro" | "ok", texto: string, conversa = false): never {
  const params = new URLSearchParams(origemAnuncio(voltarAnuncios(form.get("voltar"))));
  params.set(chave, texto);
  redirect(`${linkAdminAnuncio(id)}?${params}${conversa ? "#conversa" : ""}`);
}

export async function administrarAnuncio(id: string, esperado: StatusAnuncio, atualizado: string, acao: string, form: FormData) {
  const { supabase } = await exigirTela("anuncios");
  if (!ehUuid(id)) notFound();
  const motivo = String(form.get("motivo") ?? "").trim();
  if (acao !== "revisar" && acao !== "aprovar" && acao !== "recusar") aviso(id, form, "erro", "Escolha uma ação válida.");
  if (acao !== "aprovar" && (motivo.length < 3 || motivo.length > 280)) aviso(id, form, "erro", "Informe um motivo entre 3 e 280 caracteres.");
  const { data, error } = await supabase.rpc("admin_gerenciar_anuncio", {
    p_id: id, p_acao: acao, p_esperado: esperado, p_atualizado: atualizado, p_motivo: motivo || null,
  });
  if (error) aviso(id, form, "erro", traduzirErro(error).mensagem);
  revalidatePath(LINK_ADMIN_ANUNCIOS, "page");
  revalidatePath("/admin/moderacao");
  revalidatePath("/minha-conta/anuncios");
  revalidatePath("/");
  revalidatePath("/busca");
  revalidatePath("/anuncio/[idslug]", "page");
  revalidatePath("/loja/[slug]", "page");
  aviso(id, form, "ok", data === "ativo" ? "Anúncio aprovado e no ar." : data === "em_analise" ? "Anúncio enviado para revisão da equipe." : "Anúncio recusado e fora do ar.");
}

export async function abrirAtendimento(id: string, form: FormData) {
  const { supabase } = await exigirTela("anuncios");
  if (!ehUuid(id)) notFound();
  const { data, error } = await supabase.rpc("abrir_atendimento_anuncio", { p_anuncio: id });
  if (error || !data) aviso(id, form, "erro", error ? traduzirErro(error).mensagem : "Não foi possível abrir a conversa.");
  redirect(`${linkAdminAnuncio(id)}${origemAnuncio(voltarAnuncios(form.get("voltar")))}#conversa`);
}

export async function delegarAtendimento(id: string, conversa: string, ativo: boolean, versao: number, form: FormData) {
  const { supabase } = await exigirTela("anuncios");
  if (!ehUuid(id) || !ehUuid(conversa) || typeof ativo !== "boolean" || !Number.isSafeInteger(versao)) notFound();
  const { error } = await supabase.rpc("delegar_atendimento_aki", { p_conversa: conversa, p_ativo: ativo, p_versao: versao });
  if (error) aviso(id, form, "erro", traduzirErro(error).mensagem, true);
  aviso(id, form, "ok", ativo ? "A Lia pode responder nesta conversa." : "A equipe retomou o atendimento.", true);
}

/** P5b-2a: super admin abre a edição do anúncio de outra pessoa (motivo, 2 horas, aviso ao dono). O banco confere tudo. */
export async function editarComoEquipe(id: string, form: FormData) {
  const { supabase } = await exigirTela("anuncios");
  if (!ehUuid(id)) notFound();
  const motivo = String(form.get("motivo") ?? "").replace(/\s+/g, " ").trim();
  if (motivo.length < 3 || motivo.length > 300) aviso(id, form, "erro", "Informe um motivo entre 3 e 300 caracteres.");
  const { error } = await supabase.rpc("admin_abrir_edicao_anuncio", { p_anuncio: id, p_motivo: motivo });
  if (error) aviso(id, form, "erro", traduzirErro(error).mensagem);
  redirect(urlPasso("fotos", id, true));
}
