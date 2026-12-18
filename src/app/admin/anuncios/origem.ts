import { LINK_ADMIN_ANUNCIOS, LINK_ADMIN_ATENDIMENTOS } from "@/lib/rotas";

// A ficha só oferece retorno para as duas listas do painel, com seus filtros e página.
export function voltarAnuncios(valor: unknown) {
  if (typeof valor === "string" && valor.length <= 1500 && !/[\\#\u0000-\u001f]/.test(valor)) {
    const caminho = valor.split("?", 1)[0];
    if (caminho === LINK_ADMIN_ANUNCIOS || caminho === LINK_ADMIN_ATENDIMENTOS) return valor;
  }
  return LINK_ADMIN_ANUNCIOS;
}

export function origemAnuncio(voltar: string) {
  return voltar === LINK_ADMIN_ANUNCIOS ? "" : `?${new URLSearchParams({ voltar })}`;
}
