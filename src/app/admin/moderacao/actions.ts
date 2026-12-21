"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigirTela } from "@/lib/admin/equipe";
import { traduzirErro } from "@/lib/erros";
import { ehUuid } from "@/lib/formato";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Tela 4 · Moderação. Quem pode é o banco: moderar_anuncio, moderar_pedido, resolver_denuncia,
// moderar_banner_vitrine e moderar_radar aceitam administrador e moderador; congelar_anuncio, só o
// administrador (Compliance). Cada mudança fica em logs_atividade com quem fez.

/** Volta para a tela com um aviso no topo (erro do banco em texto simples, sem detalhe técnico). */
function destinoFila(falha: string | null, aviso?: string) {
  revalidatePath("/admin", "layout");
  const q = falha ? `falha=${encodeURIComponent(falha.slice(0, 200))}` : `aviso=${encodeURIComponent(aviso ?? "Feito.")}`;
  return `/admin/moderacao?${q}`;
}

function voltar(falha: string): never {
  redirect(destinoFila(falha));
}

export async function decidirAnuncio(decisao: string, form: FormData): Promise<void> {
  redirect(await decidirAnuncioNaFila(decisao, form));
}

export async function decidirAnuncioNaFila(decisao: string, form: FormData): Promise<string> {
  const { supabase, userId, papel } = await exigirTela("moderacao");
  if (!["aprovar", "recusar", "congelar"].includes(decisao)) return destinoFila("Escolha uma decisão válida para o anúncio.");
  const id = String(form.get("id") ?? "");
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 300);
  if (!ehUuid(id)) return destinoFila("Anúncio não encontrado.");

  if (decisao === "congelar") {
    if (papel !== "administrador") return destinoFila("Só um administrador pode congelar anúncios.");
    const { error } = await supabase.rpc("congelar_anuncio", { p_anuncio_id: id, p_motivo: motivo || "Congelado pelo Compliance" });
    if (error) return destinoFila(traduzirErro(error).mensagem);
    // congelar (só administrador) não fecha as denúncias sozinho: ficam como procedentes
    const { error: erroDenuncias } = await supabase
      .from("denuncias")
      .update({ status: "procedente", resolvido_por: userId, resolvido_em: new Date().toISOString() })
      .eq("alvo_tipo", "anuncio")
      .eq("alvo_id", id)
      .eq("status", "aberta");
    if (erroDenuncias) return destinoFila("Anúncio congelado. Não foi possível concluir as denúncias. Confira as que continuam abertas.");
  } else if (papel === "administrador") {
    // A mesma decisão da ficha confere a versão, valida a loja e avisa o anunciante.
    const atualizado = String(form.get("atualizado") ?? "");
    if (!Number.isFinite(Date.parse(atualizado))) return destinoFila("Atualize a fila e confira o anúncio antes de decidir.");
    if (decisao === "recusar" && (motivo.length < 3 || motivo.length > 280)) return destinoFila("Informe um motivo entre 3 e 280 caracteres.");
    const { error } = await supabase.rpc("admin_gerenciar_anuncio", {
      p_id: id, p_acao: decisao, p_esperado: "em_analise", p_atualizado: atualizado, p_motivo: motivo || null,
    });
    if (error) return destinoFila(traduzirErro(error).mensagem);
  } else {
    const { error } = await supabase.rpc("moderar_anuncio", { p_id: id, p_decisao: decisao, p_motivo: motivo || null });
    if (error) return destinoFila(traduzirErro(error).mensagem);
  }
  return destinoFila(null, decisao === "aprovar" ? "Anúncio aprovado." : decisao === "recusar" ? "Anúncio recusado." : "Anúncio congelado.");
}

export async function decidirPedido(decisao: string, form: FormData): Promise<void> {
  redirect(await decidirPedidoNaFila(decisao, form));
}

export async function decidirPedidoNaFila(decisao: string, form: FormData): Promise<string> {
  const { supabase } = await exigirTela("moderacao");
  if (decisao !== "aprovar" && decisao !== "recusar") return destinoFila("Escolha uma decisão válida para o pedido.");
  const id = String(form.get("id") ?? "");
  const aprovar = decisao === "aprovar";
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 300);
  if (!ehUuid(id)) return destinoFila("Pedido não encontrado.");
  const { error } = await supabase.rpc("moderar_pedido", { p_id: id, p_decisao: aprovar ? "aprovar" : "recusar", p_motivo: motivo || null });
  if (error) return destinoFila(traduzirErro(error).mensagem);
  revalidatePath("/radar", "layout");
  return destinoFila(null, aprovar ? "Pedido aprovado." : "Pedido recusado.");
}

export async function resolverDenuncia(decisao: string, form: FormData): Promise<void> {
  redirect(await resolverDenunciaNaFila(decisao, form));
}

export async function resolverDenunciaNaFila(decisao: string, form: FormData): Promise<string> {
  const { supabase } = await exigirTela("moderacao");
  if (decisao !== "sim" && decisao !== "nao") return destinoFila("Escolha uma decisão válida para a denúncia.");
  const id = String(form.get("id") ?? "");
  if (!ehUuid(id)) return destinoFila("Denúncia não encontrada.");
  const procede = decisao === "sim";
  const { error } = await supabase.rpc("resolver_denuncia", { p_id: id, p_procedente: procede });
  if (error) return destinoFila(traduzirErro(error).mensagem);
  return destinoFila(null, procede ? "Denúncia marcada como procedente." : "Denúncia marcada como não procedente.");
}

/**
 * Tira a foto do banner de uma loja (volta para o banner modelo) e grava o motivo, que o dono vê
 * em "Minha loja". O banco guarda o endereço tirado (o dono não grava a mesma foto de novo) e a
 * mudança fica no histórico (logs_atividade). Depois o arquivo sai do Storage: sem a chave secreta
 * no servidor, o arquivo fica, mas a foto já saiu da vitrine.
 */
export async function tirarFotoBanner(form: FormData): Promise<void> {
  const { supabase } = await exigirTela("moderacao");
  const id = String(form.get("id") ?? "");
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 300);
  if (!ehUuid(id)) voltar("Loja não encontrada.");
  const { data, error } = await supabase.rpc("moderar_banner_vitrine", { p_vitrine: id, p_motivo: motivo || null });
  if (error) voltar(traduzirErro(error).mensagem);
  const caminho = caminhoNoBucket(typeof data === "string" ? data : null);
  if (caminho) {
    try {
      await supabaseAdmin().storage.from("anuncios").remove([caminho]);
    } catch {
      // sem a chave secreta ou Storage fora do ar: a foto já não aparece na vitrine
    }
  }
  revalidatePath("/admin", "layout");
  revalidatePath("/loja", "layout");
}

/** "<usuario>/vitrine/<arquivo>" de um endereço público do bucket "anuncios" do Mercado da Região (ou null). */
function caminhoNoBucket(url: string | null): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const prefixo = `${base}/storage/v1/object/public/anuncios/`;
  if (!url || !base || !url.startsWith(prefixo)) return null;
  const caminho = decodeURIComponent(url.slice(prefixo.length).split("?")[0]);
  return /^[A-Za-z0-9_]+\/vitrine\/[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(caminho) ? caminho : null;
}

/**
 * Radar: ocultar, devolver ou remover um pedido ou uma proposta (moderar_radar no banco).
 * O motivo é obrigatório para ocultar/remover; tudo fica no histórico (logs_atividade).
 */
export async function moderarRadar(acao: string, form: FormData): Promise<void> {
  const { supabase } = await exigirTela("moderacao");
  const tipo = form.get("tipo");
  const id = String(form.get("id") ?? "");
  const motivo = String(form.get("motivo") ?? "").trim().slice(0, 300);
  if (tipo !== "pedido" && tipo !== "proposta") voltar("Tipo de conteúdo inválido.");
  if (!ehUuid(id)) voltar("Conteúdo não encontrado.");
  if (!["ocultar", "devolver", "remover"].includes(acao)) voltar("Escolha uma ação válida para o Radar.");
  if (acao !== "devolver" && motivo.length < 3) voltar("Escreva o motivo (o dono vê e fica no histórico).");
  // Remover apaga de vez (o pedido leva junto as propostas): só com a caixa de confirmação marcada
  if (acao === "remover" && form.get("confirmar_remover") !== "sim") {
    redirect(`/admin/moderacao?erro=${encodeURIComponent('Para remover de vez, marque "Sim, remover de vez" e toque em Remover de novo.')}#radar`);
  }
  const { error } = await supabase.rpc("moderar_radar", { p_tipo: tipo, p_id: id, p_acao: acao, p_motivo: motivo || null });
  revalidatePath("/admin", "layout");
  revalidatePath("/radar", "layout");
  if (error) redirect(`/admin/moderacao?erro=${encodeURIComponent(traduzirErro(error).mensagem)}#radar`);
  redirect(`/admin/moderacao?ok=${encodeURIComponent(acao === "devolver" ? "Devolvido ao ar." : acao === "remover" ? "Removido." : "Tirado do ar.")}#radar`);
}
