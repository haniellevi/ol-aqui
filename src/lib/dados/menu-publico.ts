import "server-only";

// Só listas públicas, lidas sem sessão. Nunca compartilha a promessa de outra requisição.
export function menuPublico<T>(ler: () => Promise<T[]>) {
  let salvo: { itens: T[]; ate: number } | undefined;
  return async () => {
    if (process.env.CLOUDFLARE_SOMENTE_LEITURA === "1") return ler();
    const inicio = Date.now();
    if (salvo && salvo.ate > inicio) return structuredClone(salvo.itens);
    const itens = await ler();
    if (itens.length && (!salvo || salvo.ate <= inicio)) {
      salvo = { itens: structuredClone(itens), ate: inicio + 30_000 };
    }
    return itens;
  };
}
