import { centavosDe, reais } from "@/lib/admin/formato";

/**
 * Pedido de confirmação ao mudar o preço de um plano: mostra o antigo e o novo, como no preço de destaque.
 * Sem mudança, ou com texto que não vira preço, não pergunta: o servidor diz o que está errado.
 */
export function pedidoPrecoPlano(antesCentavos: number, digitado: string) {
  let novo: number;
  try {
    // Mesma leitura do servidor (salvarPlano): vazio grava zero.
    novo = centavosDe(digitado) ?? 0;
  } catch {
    return null;
  }
  if (novo === antesCentavos) return null;
  return {
    titulo: "Confirmar o novo preço?",
    texto: `Antes ${reais(antesCentavos)}, agora ${reais(novo)}. Vale para novas assinaturas.`,
    acao: "Salvar",
  };
}
