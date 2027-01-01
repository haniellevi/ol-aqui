"use server";

import { unstable_rethrow } from "next/navigation";
import { exigirAdmin } from "@/lib/admin/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ehUuid } from "@/lib/formato";
import { idUsuarioValido } from "@/lib/admin/gestao";

export async function prepararFotoGestao(tipo: "usuario" | "loja" | "premio", id: string, campo: string, formato: "webp" | "jpg") {
  try {
    const { supabase } = await exigirAdmin();
    if (!["webp", "jpg"].includes(formato) || !["usuario", "loja", "premio"].includes(tipo)) return { erro: "Formato inválido." };
    if (tipo === "premio") {
      // Foto do prêmio e de quem ganhou o Mercado Premiado: são da região, não de uma conta.
      if (!ehUuid(id) || !["premio_foto_url", "foto_ganhador_url"].includes(campo)) return { erro: "Imagem inválida." };
      const { data } = await supabase.from("microrregioes").select("id").eq("id", id).maybeSingle();
      if (!data) return { erro: "Região não encontrada." };
      return await prepararEnvio(`premiado/${id}/admin-${crypto.randomUUID()}.${formato}`);
    }
    if (tipo === "usuario" ? !idUsuarioValido(id) || campo !== "avatar_url" : !ehUuid(id) || !["logo_url", "capa_url", "banner_url"].includes(campo))
      return { erro: "Imagem inválida." };
    const { data, error } = await supabase.rpc(tipo === "usuario" ? "admin_usuario" : "admin_loja_detalhe", { p_id: id });
    if (error || !data || data.revogado) return { erro: "Não foi possível abrir o cadastro para enviar a foto." };
    const dono = tipo === "usuario" ? id : data.dono_id;
    if (!idUsuarioValido(dono)) return { erro: "Titular inválido." };
    const pasta = tipo === "usuario" ? "perfil" : campo === "banner_url" ? "vitrine" : "loja";
    return await prepararEnvio(`${dono}/${pasta}/admin-${crypto.randomUUID()}.${formato}`);
  } catch (e) {
    unstable_rethrow(e);
    return { erro: "Não foi possível preparar o envio. Tente novamente." };
  }
}

async function prepararEnvio(caminho: string): Promise<{ urlEnvio?: string; urlPublica?: string; erro?: string }> {
  const bucket = supabaseAdmin().storage.from("anuncios");
  const envio = await bucket.createSignedUploadUrl(caminho);
  if (envio.error || !envio.data) return { erro: "Não foi possível preparar o envio. Tente novamente." };
  return { urlEnvio: envio.data.signedUrl, urlPublica: bucket.getPublicUrl(caminho).data.publicUrl };
}
