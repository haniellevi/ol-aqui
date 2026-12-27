import "server-only";
import { unstable_rethrow } from "next/navigation";
import { registrarFalha } from "@/lib/falhas";

/**
 * Roda uma leitura e, se algo quebrar (rede, variável faltando), devolve o padrão
 * em vez de mostrar erro técnico. Repassa os sinais internos do Next (redirect, notFound, página dinâmica).
 * Além disso anota a falha no painel (tipo leitura_banco: qualquer exceção do caminho, não só do banco).
 */
export async function seguro<T>(leitura: () => Promise<T>, padrao: T): Promise<T> {
  try {
    return await leitura();
  } catch (e) {
    unstable_rethrow(e);
    await registrarFalha("leitura_banco").catch(() => undefined);
    return padrao;
  }
}
