/** Quantos itens da fila ainda não aparecem na tela (o total real menos o que a tela mostra). Nunca negativo. */
export function quantosFaltam(total: number, mostrados: number): number {
  return Math.max(0, total - mostrados);
}
