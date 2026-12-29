"use server";
import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { contaEmExclusao } from "@/lib/conta-exclusao";
import { garantirPerfil } from "@/lib/perfil";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ehUuid } from "@/lib/formato";
import { dddDoPerfil, numeroComRegiao } from "@/lib/telefone-regiao";
import { WHATSAPP_JA_VINCULADO, whatsappJaVinculado } from "@/lib/erros";
import { configuracaoWhatsapp, enviarCodigo, novoCodigo, numeroWhatsapp, resumoCodigo, validarTurnstile } from "@/lib/whatsapp/servico";

export type EstadoCodigo = { erro?: string; aviso?: string; desafio?: string; confirmado?: boolean; encerrado?: boolean; aguardar?: number; sessaoExpirada?: boolean };
const SEM_SESSAO = { erro: "Sua sessão terminou. Entre de novo para confirmar o celular.", sessaoExpirada: true };
export async function solicitarCodigo(numero: unknown, token: unknown, contaExibida: string): Promise<EstadoCodigo> {
  try {
    const { userId } = await auth();
    if (!userId || userId !== contaExibida) return SEM_SESSAO;
    const fone = await numeroComRegiao(numero, () => dddDoPerfil(userId), numeroWhatsapp);
    if (!fone) return { erro: "Informe um celular brasileiro com DDD." };
    const config = configuracaoWhatsapp();
    if (!await validarTurnstile(token, config)) return { erro: "Refaça a verificação de segurança e tente novamente." };
    if (await garantirPerfil() !== userId) return { erro: "Não conseguimos confirmar sua conta." };
    if (await contaEmExclusao(userId)) return { erro: "Sua conta está para ser excluída. Cancele a exclusão antes de confirmar o celular." };
    const codigo = novoCodigo(userId, config.segredo), db = supabaseAdmin();
    const { data, error } = await db.rpc("reservar_codigo_whatsapp", { p_usuario: userId, p_id: codigo.id, p_numero: fone, p_resumo: codigo.resumo });
    if (error) return { erro: "Não conseguimos preparar o código. Tente novamente mais tarde." };
    if (data === "aguarde") return { erro: "Aguarde um minuto antes de pedir outro código.", aguardar: 60 };
    // Neutro: não diz de quem é o número nem quem já o usa.
    if (data === "em_uso") return { erro: "Este número não pode ser usado aqui. Use outro número ou fale com a equipe." };
    if (data === "teto_numero") return { erro: "Este número já recebeu o máximo de códigos de hoje. Tente de novo amanhã, a partir de 0h." };
    if (data === "teto_conta") return { erro: "Você já pediu o máximo de códigos de hoje. Tente de novo amanhã, a partir de 0h." };
    if (data !== "reservado") return { erro: "Não conseguimos preparar o código." };
    const envio = await enviarCodigo(fone, codigo.codigo, config);
    const { error: erroRegistro } = await db.from("whatsapp_desafios").update({ envio }).eq("id", codigo.id).eq("usuario_id", userId);
    // A nova reserva já cancelou o código anterior, mesmo quando a mensagem não saiu.
    if (envio === "falha") return { encerrado: true, erro: "O WhatsApp de verificação está indisponível agora. Tente mais tarde.", aguardar: 60 };
    return { desafio: codigo.id, aguardar: 60, aviso: envio === "incerto" || erroRegistro
      ? "Não conseguimos confirmar o envio. Se o código chegar ao seu WhatsApp, digite-o abaixo."
      : "Confira seu WhatsApp. O código pode demorar um pouco." };
  } catch { return { erro: "Não foi possível solicitar o código agora. Tente novamente mais tarde." }; }
}

export async function confirmarCodigo(desafio: unknown, codigo: unknown): Promise<EstadoCodigo> {
  try {
    const { userId } = await auth();
    if (!userId) return SEM_SESSAO;
    if (typeof desafio !== "string" || !ehUuid(desafio) || typeof codigo !== "string" || !/^\d{6}$/.test(codigo)) return { erro: "Digite os seis números do código recebido." };
    const segredo = process.env.WHATSAPP_OTP_SECRET;
    if (!segredo || segredo.length < 32) return { erro: "A confirmação está indisponível. Tente mais tarde." };
    const { data, error } = await supabaseAdmin().rpc("confirmar_codigo_whatsapp", { p_usuario: userId, p_id: desafio, p_resumo: resumoCodigo(userId, desafio, codigo, segredo) });
    if (data === "numero_vinculado" || whatsappJaVinculado(error)) {
      return { encerrado: true, erro: `${WHATSAPP_JA_VINCULADO} Use outro número ou procure o suporte.` };
    }
    if (error) return { erro: "Não conseguimos conferir o código. Tente novamente." };
    if (data !== "confirmado") return { encerrado: data !== "incorreto", erro: data === "bloqueado" ? "Você atingiu três erros. Solicite um novo código." : data === "expirado" ? "Este código expirou. Solicite um novo código." : data === "incorreto" ? "Código incorreto. Confira a mensagem recebida." : "Este código não pode ser usado. Solicite um novo código." };
    revalidatePath("/minha-conta", "layout"); revalidatePath("/radar", "layout");
    return { confirmado: true };
  } catch { return { erro: "Não conseguimos conferir o código. Tente novamente." }; }
}
