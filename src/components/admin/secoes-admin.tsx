"use client";

import Link from "next/link";
import { LinkArea } from "./link-area";
import { usePathname } from "next/navigation";
import { entradaAdminAtiva } from "@/lib/admin/navegacao";

const SECOES: Record<string, { href: string; nome: string }[]> = {
  "/admin": [
    { href: "/admin", nome: "Resumo" },
    { href: "/admin/visitas", nome: "Visitas" },
    { href: "/admin/produtos", nome: "Produtos" },
    { href: "/admin/relatorios", nome: "Relatórios" },
  ],
  "/admin/lojas": [{ href: "/admin/lojas", nome: "Vendedores" }, { href: "/admin/funil", nome: "Captação" }, { href: "/admin/usuarios", nome: "Usuários" }, { href: "/admin/lixeira", nome: "Lixeira" }],
  "/admin/anuncios": [{ href: "/admin/anuncios", nome: "Catálogo" }, { href: "/admin/anuncios/conversas", nome: "Atendimentos" }],
};

export function SecoesAdmin() {
  const caminho = usePathname();
  const entrada = entradaAdminAtiva(caminho);
  if (entrada === "/admin/configuracoes") {
    // Página mais funda (ex.: /admin/categorias/sugeridas) já tem o próprio "voltar" para a página de cima.
    const funda = caminho.split("/").filter(Boolean).length > 2;
    return caminho !== entrada && !funda ?<Link href={entrada} className="mb-2 inline-flex min-h-toque items-center text-sm font-semibold text-laranja-escuro hover:underline">Voltar às configurações</Link> : null;
  }
  const secoes = SECOES[entrada];
  if (!secoes) return null;
  const atual = [...secoes].reverse().find(s => caminho === s.href || (s.href !== "/admin" && caminho.startsWith(`${s.href}/`)))?.href;
  return <nav aria-label="Seções desta área" className="mb-2 flex flex-wrap gap-2 border-b border-borda pb-1 md:mb-4">
    {secoes.map(s => <LinkArea key={s.href} href={s.href} aria-current={atual === s.href ? "page" : undefined}
      className="inline-flex min-h-toque min-w-toque flex-auto items-center justify-center rounded-campo px-1 text-legenda font-semibold text-texto-suave hover:bg-selecao aria-[current=page]:bg-selecao aria-[current=page]:text-beringela md:flex-none md:px-3 md:text-sm">
      {s.nome}
    </LinkArea>)}
  </nav>;
}
