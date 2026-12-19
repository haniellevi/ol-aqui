"use client";

import { useState } from "react";
import Image from "next/image";
import { marca } from "@/lib/marca";
import Link from "next/link";
import { LinkArea } from "./link-area";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@clerk/nextjs";
import { BarChart3, CalendarCheck, House, LogOut, Megaphone, Menu, Receipt, ShieldAlert, SlidersHorizontal, Store } from "lucide-react";
import { Folha, FolhaContent, FolhaHeader, FolhaTitle, FolhaTrigger } from "@/components/ui/folha";
import { cn } from "@/lib/utils";
import { podeVerLink, type Papel } from "@/lib/tipos-equipe";
import { ENTRADAS_ADMIN, entradaAdminAtiva } from "@/lib/admin/navegacao";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger,
} from "@/components/ui/sidebar";

const ICONES = { "/admin/hoje": CalendarCheck, "/admin/lojas": Store, "/admin/anuncios": Megaphone,
  "/admin/moderacao": ShieldAlert, "/admin/pagamentos": Receipt, "/admin": BarChart3, "/admin/configuracoes": SlidersHorizontal };
const ATALHOS = new Set(["/admin/hoje", "/admin/lojas", "/admin/anuncios", "/admin"]);
const ITENS = ENTRADAS_ADMIN.map(item => ({ ...item, icone: ICONES[item.href] }));

/**
 * Menu do painel. No computador é a barra lateral (peça Sidebar), que recolhe para só ícones
 * pelo botão do topo ou Ctrl+B; no celular há atalhos e um menu completo, sem rolagem lateral.
 * `papel`: o menu mostra só as telas que o papel usa (tela 14). Link sem regra = só administrador.
 */
export function NavAdmin({ pendencias, papel, inicio, aberta = true }: { pendencias: number; papel: Papel; inicio: string; aberta?: boolean }) {
  const atual = usePathname();
  const itens = ITENS.filter((i) => podeVerLink(papel, i.href));
  const [menu, abrirMenu] = useState(false);
  const entrada = entradaAdminAtiva(atual);
  const ehAtivo = (href: string) => entrada === href;
  const atalhos = itens.length <= ATALHOS.size ? itens : itens.filter(i => ATALHOS.has(i.href));
  const menuAtivo = !atalhos.some(i => ehAtivo(i.href));
  const mostrarFila = pendencias > 0 && itens.some(i => i.href === "/admin/moderacao");
  const contador = mostrarFila && (
    <span className="rounded-full bg-perigo px-1.5 text-legenda leading-5 font-bold text-white">
      <span aria-hidden>{pendencias > 99 ? "99+" : pendencias}</span>
      <span className="sr-only">{pendencias} {pendencias === 1 ? "pendência" : "pendências"} de moderação</span>
    </span>
  );
  const atalho = (ativo: boolean) => cn(
    "relative flex min-h-14 min-w-toque flex-1 flex-col items-center justify-center gap-1 text-legenda leading-4 text-texto-suave hover:bg-fundo",
    ativo && "bg-selecao font-semibold text-beringela [&_svg]:text-laranja-escuro",
  );
  return (
    <>
    <SidebarProvider defaultOpen={aberta} className="contents" style={{ "--sidebar-width": "14rem" } as React.CSSProperties}>
      <Sidebar collapsible="icon" className="border-sidebar-border">
        <SidebarHeader className="h-16 flex-row items-center justify-between gap-2 px-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <Link href={inicio} className="flex min-h-toque min-w-0 items-center gap-2 group-data-[collapsible=icon]:hidden focus-visible:outline-2 focus-visible:outline-laranja-escuro">
            <Image src={marca.horizontal} alt="Mercado da Região" width={179} height={36} className="min-w-0" />
            <span className="text-legenda text-texto-suave">Painel</span>
          </Link>
          <SidebarTrigger className="size-toque text-texto-suave" />
        </SidebarHeader>
        <SidebarContent className="px-3 pb-4 group-data-[collapsible=icon]:px-2">
          <nav aria-label="Painel administrativo">
            <SidebarMenu>
              {itens.map(({ href, rotulo, icone: Icone }) => {
                const ativo = ehAtivo(href);
                return (
                  <SidebarMenuItem key={href}>
                    <SidebarMenuButton
                      render={<LinkArea href={href} aria-current={ativo ? "page" : undefined} />}
                      isActive={ativo}
                      tooltip={rotulo}
                      className="admin-menu-item min-h-toque gap-2.5 px-3 text-base text-texto-suave data-active:text-beringela [&_svg]:size-5 data-active:[&_svg]:text-laranja-escuro"
                    >
                      <Icone aria-hidden />
                      <span>{rotulo}</span>
                    </SidebarMenuButton>
                    {href === "/admin/moderacao" && pendencias > 0 && (
                      <SidebarMenuBadge className="top-2 right-2 rounded-full bg-perigo px-1.5 text-legenda font-bold text-white peer-hover/menu-button:text-white peer-data-active/menu-button:text-white">
                        {pendencias}
                      </SidebarMenuBadge>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </nav>
        </SidebarContent>
        <SidebarFooter className="px-3 pb-3 group-data-[collapsible=icon]:px-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton render={<Link href="/" prefetch={false} />} tooltip="Ver site" className="admin-menu-item min-h-toque gap-2.5 px-3 text-base text-beringela">
                <House aria-hidden /><span>Ver site</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SignOutButton redirectUrl="/">
                <SidebarMenuButton type="button" aria-label="Sair" tooltip="Sair" className="admin-menu-item min-h-toque gap-2.5 px-3 text-base text-beringela">
                  <LogOut aria-hidden />
                  <span>Sair</span>
                </SidebarMenuButton>
              </SignOutButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    </SidebarProvider>
    <nav aria-label="Painel administrativo" className="admin-nav-mobile @container/nav fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t border-borda bg-cartao md:hidden">
      {atalhos.map(({ href, rotulo, icone: Icone }) => (
        <LinkArea
          key={href}
          href={href}
          aria-current={ehAtivo(href) ? "page" : undefined}
          className={cn(atalho(ehAtivo(href)), href === "/admin" && "min-w-16", href === "/admin/anuncios" && "min-w-14", href !== inicio && "@max-[19rem]/nav:hidden")}
        >
          <span className="flex items-center gap-1">
            <Icone className="size-5" aria-hidden />
            {href === "/admin/moderacao" && contador}
          </span>
          {rotulo}
        </LinkArea>
      ))}
      <Folha open={menu} onOpenChange={abrirMenu}>
        <FolhaTrigger className={cn(atalho(menuAtivo || menu), "min-w-14")}>
          <span className="flex items-center gap-1">
            <Menu className="size-5" aria-hidden />
            {!atalhos.some(i => i.href === "/admin/moderacao") && contador}
          </span>
          Menu
          {menuAtivo && <span className="sr-only">, área atual {itens.find(i => ehAtivo(i.href))?.rotulo}</span>}
        </FolhaTrigger>
        <FolhaContent>
          <FolhaHeader><FolhaTitle>Painel administrativo</FolhaTitle></FolhaHeader>
          <div className="@container/menu">
            <nav aria-label="Todas as áreas" className="grid gap-2 @min-[17rem]/menu:grid-cols-2">
              {itens.map(({ href, rotulo, icone: Icone }) => (
                <LinkArea key={href} href={href} aria-current={ehAtivo(href) ? "page" : undefined}
                  onClick={() => abrirMenu(false)}
                  className="flex min-h-toque flex-wrap items-center gap-2 rounded-campo px-2 text-sm font-semibold text-beringela hover:bg-fundo aria-[current=page]:bg-selecao">
                  <Icone className="size-4 shrink-0 text-laranja-escuro" aria-hidden />
                  <span className="min-w-0">{rotulo}</span>
                  {href === "/admin/moderacao" && contador}
                </LinkArea>
              ))}
            </nav>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-borda pt-2 text-sm font-semibold text-beringela">
            <Link href="/" prefetch={false} onClick={() => abrirMenu(false)} className="flex min-h-toque items-center gap-2 px-2">
              <House className="size-4" aria-hidden />Ver site
            </Link>
            <SignOutButton redirectUrl="/">
              <button type="button" className="flex min-h-toque items-center gap-2 px-2">
                <LogOut className="size-4" aria-hidden />Sair da conta
              </button>
            </SignOutButton>
          </div>
        </FolhaContent>
      </Folha>
    </nav>
    </>
  );
}
