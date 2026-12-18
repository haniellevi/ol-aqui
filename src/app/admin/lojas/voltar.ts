import { LINK_ADMIN_LOJAS } from "@/lib/rotas";

// A ficha só aceita o caminho da própria lista com seus filtros.
export function voltarParaLojas(valor: string | string[] | undefined) {
  if (typeof valor !== "string" || !valor.startsWith(LINK_ADMIN_LOJAS + "?")) return LINK_ADMIN_LOJAS;
  const filtros = new URLSearchParams(valor.slice(LINK_ADMIN_LOJAS.length + 1));
  const retorno = new URLSearchParams();
  for (const chave of ["q", "situacao", "regiao", "tipo", "pagina"]) {
    const dado = filtros.get(chave);
    if (dado) retorno.set(chave, dado.slice(0, 80));
  }
  return retorno.size ? `${LINK_ADMIN_LOJAS}?${retorno}` : LINK_ADMIN_LOJAS;
}
