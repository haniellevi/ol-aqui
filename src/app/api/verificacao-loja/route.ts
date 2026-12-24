import { auth } from "@clerk/nextjs/server";
import { cnpjValido, soDigitos } from "@/lib/cpf-cnpj";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ERRO_CPF_NO_CNPJ } from "@/lib/verificacao-loja/constantes";
import { lerArquivoEnvio, lerFormularioEnvio, respostaEnvio } from "@/lib/verificacao-loja/leitura-envio";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return respostaEnvio(401, "Entre na sua conta para enviar os documentos.");
  const formulario = await lerFormularioEnvio(req);
  if (formulario instanceof Response) return formulario;

  const bruto = formulario.get("cnpj");
  const cnpj = soDigitos(typeof bruto === "string" ? bruto : "");
  if (cnpj.length === 11) return respostaEnvio(400, ERRO_CPF_NO_CNPJ);
  if (!cnpjValido(cnpj)) return respostaEnvio(400, "Confira o número do CNPJ.");

  const [comprovante, fachada] = await Promise.all([
    lerArquivoEnvio(formulario.get("comprovante")), lerArquivoEnvio(formulario.get("fachada")),
  ]);
  if (!comprovante.ok || !comprovante.base64) return respostaEnvio(400, "Envie o comprovante de endereço, com até 2 MB.");
  if (!fachada.ok) return respostaEnvio(400, "A foto da fachada deve ter até 2 MB.");

  try {
    const { data, error } = await supabaseAdmin().rpc("enviar_verificacao_loja", {
      p_usuario: userId, p_cnpj: cnpj, p_comprovante: comprovante.base64, p_fachada: fachada.base64,
    });
    if (error) return respostaEnvio(503, "Não foi possível confirmar o envio. Confira a situação na sua loja antes de tentar novamente.");
    switch (data) {
      case "enviada": return respostaEnvio(200, "Documentos enviados para conferência.");
      case "pendente": return respostaEnvio(409, "Sua loja já tem um envio em análise. Atualize esta página.");
      case "verificada": return respostaEnvio(409, "Sua loja já foi verificada.");
      case "conta": return respostaEnvio(403, "O envio é para contas de loja.");
      case "whatsapp": return respostaEnvio(403, "Confirme seu WhatsApp antes de enviar.");
      case "limite": return respostaEnvio(429, "Você atingiu o limite de envios em 24 horas. Tente novamente mais tarde.");
      case "cnpj": return respostaEnvio(400, "Esse CNPJ não pode ser usado. Confira o número ou fale com a equipe pela Ajuda.");
      case "invalido": return respostaEnvio(400, "Envie arquivos em PDF, JPG ou PNG, cada um com até 2 MB.");
      default: return respostaEnvio(503, "Não foi possível confirmar o envio. Consulte a situação na sua loja.");
    }
  } catch {
    return respostaEnvio(503, "O envio está indisponível agora. Tente novamente.");
  }
}
