// Mercado Premiado: regras que o site e o navegador usam. Quem decide é o banco (migrações 20270102*);
// aqui ficam só os formatos, os nomes e a conta do ganhador para mostrar na tela.

/** Código do link de indicação: 7 letras ou números, sem I, O, 0 e 1. Igual ao do banco (premiado_codigos). */
export const CODIGO_INDICACAO = /^[A-HJ-NP-Z2-9]{7}$/;

export type AcaoPremiada = "captura" | "indicou" | "indicado" | "anuncio" | "loja" | "radar" | "vendido";

/** O que a pessoa fez para ganhar o número. */
export const NOME_ACAO: Record<AcaoPremiada, string> = {
  captura: "Pegou o número do dia",
  indicou: "Indicou um amigo",
  indicado: "Entrou pelo link de um amigo",
  anuncio: "Publicou um anúncio",
  loja: "Criou uma loja",
  radar: "Fez um pedido no Radar",
  vendido: "Marcou um anúncio como vendido",
};

/**
 * O número mais próximo do resultado, para cima ou para baixo. Empate: o maior.
 * 99999 e 00000 não são vizinhos. Sem números → null.
 */
export function maisProximo(numeros: string[], resultado: string): string | null {
  const alvo = Number(resultado);
  let melhor: string | null = null;
  for (const n of numeros) {
    const diferenca = melhor === null ? -1 : Math.abs(Number(n) - alvo) - Math.abs(Number(melhor) - alvo);
    if (diferenca < 0 || (diferenca === 0 && Number(n) > Number(melhor))) melhor = n;
  }
  return melhor;
}
