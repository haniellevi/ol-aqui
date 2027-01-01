import Link from "next/link";
import type { ComponentProps } from "react";

// O GET direto repõe a lista e os campos de busca juntos. Na navegação interna,
// seletores sem controle podem manter o filtro antigo mesmo após limpar o endereço.
const listas = new Set(["/admin", "/admin/usuarios", "/admin/lojas", "/admin/anuncios", "/admin/configuracoes", "/admin/textos", "/admin/funil", "/admin/lixeira", "/admin/premiado"]);

export function LinkArea({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  // A troca de grupo ou aba precisa carregar o formulário do endereço selecionado.
  return listas.has(href) || href.startsWith("/admin/configuracoes?grupo=") || href.startsWith("/admin/textos?") || href.startsWith("/admin/funil?") || href.startsWith("/admin/premiado?")
    ? <a href={href} {...props} />
    : <Link href={href} prefetch={false} {...props} />;
}
