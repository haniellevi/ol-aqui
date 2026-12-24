import { auth } from "@clerk/nextjs/server";
import { emailConfirmado } from "@/lib/email-confirmado";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { lerArquivoEnvio, lerFormularioEnvio, respostaEnvio } from "@/lib/verificacao-loja/leitura-envio";
import {
  ERRO_IDADE_PF, ERRO_NASCIMENTO_PF, ERRO_NOME_PF, arrumarNome, dataIso, erroNascimento, erroNomeCompleto,
} from "@/lib/verificacao-loja/pessoa-fisica";

export const runtime = "nodejs";

// Loja sem CNPJ: nome completo, nascimento e documento com foto. WhatsApp quem confere é o banco; o e-mail confirmado
// só existe no Clerk, por isso é lido aqui (nunca do que a tela manda). O documento vai direto para a equipe, sem IA.
export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return respostaEnvio(401, "Entre na sua conta para enviar os documentos.");
  const formulario = await lerFormularioEnvio(req);
  if (formulario instanceof Response) return formulario;

  const texto = (campo: string) => { const v = formulario.get(campo); return typeof v === "string" ? v : ""; };
  const nome = arrumarNome(texto("nome"));
  const nascimento = texto("nascimento");
  const invalido = erroNomeCompleto(nome) ?? erroNascimento(nascimento);
  if (invalido) return respostaEnvio(400, invalido);

  const [frente, verso] = await Promise.all([lerArquivoEnvio(formulario.get("frente")), lerArquivoEnvio(formulario.get("verso"))]);
  if (!frente.ok || !frente.base64) return respostaEnvio(400, "Envie a foto do documento, com até 2 MB.");
  if (!verso.ok) return respostaEnvio(400, "A foto do verso deve ter até 2 MB.");

  try {
    const { data, error } = await supabaseAdmin().rpc("enviar_verificacao_loja_pf", {
      p_usuario: userId, p_nome: nome, p_nascimento: dataIso(nascimento), p_frente: frente.base64, p_verso: verso.base64,
      p_email_confirmado: await emailConfirmado(),
    });
    if (error) return respostaEnvio(503, "Não foi possível confirmar o envio. Confira a situação na sua loja antes de tentar novamente.");
    switch (data) {
      case "enviada": return respostaEnvio(200, "Documentos enviados para conferência.");
      case "pendente": return respostaEnvio(409, "Sua loja já tem um envio em análise. Atualize esta página.");
      case "verificada": return respostaEnvio(409, "Sua loja já foi verificada.");
      case "tem_cnpj": return respostaEnvio(409, "Sua loja já tem um CNPJ. Envie pelo CNPJ ou fale com a equipe pela Ajuda.");
      case "conta": return respostaEnvio(403, "Só loja no ar pode pedir o selo. Se a sua loja saiu do ar, fale com a equipe pela Ajuda.");
      case "whatsapp": return respostaEnvio(403, "Confirme seu WhatsApp antes de enviar.");
      case "email": return respostaEnvio(403, "Confirme seu e-mail antes de enviar.");
      case "limite": return respostaEnvio(429, "Você atingiu o limite de envios em 24 horas. Tente novamente mais tarde.");
      case "nome": return respostaEnvio(400, ERRO_NOME_PF);
      case "nascimento": return respostaEnvio(400, ERRO_NASCIMENTO_PF);
      case "idade": return respostaEnvio(400, ERRO_IDADE_PF);
      case "invalido": return respostaEnvio(400, "Envie arquivos em PDF, JPG ou PNG, cada um com até 2 MB. A frente e o verso não podem ser o mesmo arquivo.");
      default: return respostaEnvio(503, "Não foi possível confirmar o envio. Consulte a situação na sua loja.");
    }
  } catch {
    return respostaEnvio(503, "O envio está indisponível agora. Tente novamente.");
  }
}
