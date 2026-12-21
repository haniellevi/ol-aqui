"use server";
// T38 · Minha loja: editar nome, WhatsApp, cidade, bairro e logo da vitrine.
// O banco confere o vínculo e os campos permitidos. A logo fica na pasta <dono>/loja/
// mesmo quando o gerente envia o arquivo. Banner, "Sobre nós" e as outras informações da
// vitrine completa ficam em vitrine-actions.ts.
import { revalidatePath } from "next/cache";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@/lib/supabase/server";
import { minhaVitrineCompleta } from "@/lib/dados/vitrine-completa";
import { listarCidades } from "@/lib/dados/regiao";
import { apagarFoto } from "@/lib/dados/fotos";
import { LOJA_MUDOU } from "@/lib/dados/loja-ativa";
import { traduzirErro } from "@/lib/erros";
import { linkLoja, telefoneComercialDigitado } from "@/lib/formato";
import { dddDaLoja, numeroComRegiao } from "@/lib/telefone-regiao";
import type { Resultado } from "@/lib/tipos";

const BUCKET = "anuncios";

export type EstadoLojaConta = { ok?: boolean; erro?: string; campos?: Record<string, string> } | null;
export type EnvioImagemLoja = { urlEnvio: string; urlPublica: string };

/** Endereço público aceito para a logo: só arquivo da pasta <usuario>/loja/ no Storage do Mercado da Região. */
function imagemValida(url: string, userId: string): boolean {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  if (!base) return false;
  const prefixo = `${base}/storage/v1/object/public/${BUCKET}/${userId}/loja/`;
  if (!url.startsWith(prefixo)) return false;
  const resto = url.slice(prefixo.length);
  return /^[A-Za-z0-9._-]+$/.test(resto) && !resto.includes("..");
}

/** Prepara o envio da logo direto do navegador para o Storage (endereço assinado). */
export async function prepararEnvioImagemLoja(qual: "logo", formato: "webp" | "jpg" | "png", vitrineId: string): Promise<Resultado<EnvioImagemLoja>> {
  try {
    const { userId } = await auth();
    if (!userId) return { ok: false, erro: { mensagem: "Entre na sua conta para continuar.", codigo: "28000" } };
    if (qual !== "logo") return { ok: false, erro: { mensagem: "Imagem inválida." } };
    if (!["webp", "jpg", "png"].includes(formato)) return { ok: false, erro: { mensagem: "Formato de imagem inválido." } };
    const fmt = formato;
    const v = await minhaVitrineCompleta(true);
    if (v?.tipo !== "loja" || v.status === "suspensa") return { ok: false, erro: { mensagem: "Só lojas podem mudar a logo." } };
    if (vitrineId !== v.id) return { ok: false, erro: { mensagem: LOJA_MUDOU } };

    const db = await createClient();
    // P5b-2b: a logo fica na pasta do dono, mesmo quando quem envia é o ajudante.
    const caminho = `${v.dono_id}/loja/${qual}-${crypto.randomUUID()}.${fmt}`;
    const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(caminho);
    if (error || !data) return { ok: false, erro: { mensagem: "Não deu para preparar o envio da imagem. Tente de novo." } };
    const urlPublica = db.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl;
    return { ok: true, dados: { urlEnvio: data.signedUrl, urlPublica } };
  } catch {
    return { ok: false, erro: { mensagem: "Não foi possível preparar a logo. Tente novamente." } };
  }
}

export async function salvarLoja(_antes: EstadoLojaConta, form: FormData): Promise<EstadoLojaConta> {
  try {
    const { userId } = await auth();
    if (!userId) return { erro: "Entre na sua conta para continuar." };
    const v = await minhaVitrineCompleta(true);
    if (!v || v.tipo !== "loja") return { erro: "Só lojas têm vitrine para editar." };
    if (form.get("vitrine_id") !== v.id) return { erro: LOJA_MUDOU };

    if ((v.ajudante ? ["cidade", "bairro", "logo_url"] : ["nome", "whatsapp", "cidade", "bairro", "logo_url"]).some((k) => typeof form.get(k) !== "string")) return { erro: "Recarregue a página e preencha os dados da loja." };
    // P5b-2b: nome e WhatsApp são só do dono; para o ajudante valem os de agora.
    const nome = v.ajudante ? v.nome : String(form.get("nome") ?? "").replace(/\s+/g, " ").trim();
    const whatsapp = v.ajudante ? v.whatsapp ?? "" : String(form.get("whatsapp") ?? "").trim();
    const fone = await numeroComRegiao(whatsapp, () => dddDaLoja(v.id), telefoneComercialDigitado, true);
    const cidade = String(form.get("cidade") ?? "").trim();
    const bairro = String(form.get("bairro") ?? "").replace(/\s+/g, " ").trim();
    const logo = String(form.get("logo_url") ?? "").trim();

    const campos: Record<string, string> = {};
    if (nome.length < 2 || nome.length > 80) campos.nome = "Escreva o nome da loja (de 2 a 80 letras).";
    if (whatsapp && !fone) campos.whatsapp = "WhatsApp inválido. Use o DDD e o número, ex.: (89) 99999-0000.";
    const cidades = await listarCidades(v.microrregiao_id);
    if (!cidade) campos.cidade = "Escolha a cidade da loja.";
    else if (cidade !== v.cidade && !cidades.some((c) => c.nome === cidade)) campos.cidade = "Escolha uma cidade da lista.";
    if (bairro.length > 80) campos.bairro = "Bairro muito longo (até 80 letras).";
    // Imagem nova precisa ser do Storage do Mercado da Região; a atual (mesmo endereço) pode ficar.
    if (logo && logo !== v.logo_url && !imagemValida(logo, v.dono_id)) campos.logo_url = "Envie a logo pelo botão.";
    if (Object.keys(campos).length) return { erro: "Confira os campos marcados.", campos };

    const db = await createClient();
    const { data, error } = await db
      .from("vitrines_lojas")
      .update({
        ...(v.ajudante ? {} : { nome, whatsapp: fone }),
        cidade,
        bairro: bairro || null,
        logo_url: logo || null,
      })
      .eq("id", v.id)
      .eq("dono_id", v.dono_id).select("id").maybeSingle();
    if (error) {
      const e = traduzirErro(error);
      if (e.campo) return { erro: "Confira o campo marcado.", campos: { [e.campo]: e.mensagem } };
      return { erro: e.mensagem };
    }

    if (data?.id !== v.id) return { erro: "A loja não foi atualizada. Recarregue a página e tente novamente." };

    // Logo trocada ou tirada: apaga a antiga da pasta da loja (só a do próprio usuário).
    const antigas = [v.logo_url !== (logo || null) ? v.logo_url : null].filter((u): u is string => !!u && imagemValida(u, v.dono_id));
    await Promise.allSettled(antigas.map((u) => apagarFoto(u)));

    revalidatePath("/minha-conta", "layout");
    revalidatePath(linkLoja(v.slug));
    revalidatePath("/anuncio/[idslug]", "page");
    revalidatePath("/busca");
    revalidatePath("/");
    return { ok: true };
  } catch {
    return { erro: "Não foi possível confirmar o salvamento. Seus dados continuam preenchidos; tente novamente." };
  }
}


/** Descarta somente uma logo própria que não está em uso. apagarFoto verifica referências no banco. */
export async function descartarLogo(url: string): Promise<void> {
  try {
    const { userId } = await auth();
    if (!userId) return;
    // Pasta própria ou (P5b-2b) a pasta do dono da loja que a pessoa ajuda; apagarFoto confere no banco.
    const dono = (await minhaVitrineCompleta())?.dono_id;
    if (imagemValida(url, userId) || (dono && imagemValida(url, dono))) await apagarFoto(url);
  } catch { /* A limpeza pode ser repetida sem comprometer o salvamento. */ }
}
