import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LinkArea } from "@/components/admin/link-area";
import { Aviso, Titulo, estiloBotaoSec } from "@/components/admin/ui";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Badge } from "@/components/ui/badge";
import { classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { exigirAdmin } from "@/lib/admin/auth";
import { inteiro } from "@/lib/admin/formato";
import type { UsuarioAdmin } from "@/lib/admin/gestao";
import { EMAIL, idsPeloEmail } from "@/lib/dados/equipe";
import { telefone } from "@/lib/formato";

export const metadata = { title: "Usuários" };

const POR_PAGINA = 30;
const caminho = "/admin/usuarios";

export default async function Usuarios({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase } = await exigirAdmin();
  const p = await searchParams;
  const q = typeof p.q === "string" ? p.q.trim().slice(0, 120) : "";
  const numero = typeof p.pagina === "string" ? Number(p.pagina) : 1;
  const pagina = Number.isSafeInteger(numero) && numero > 0 && numero <= 100000 ? numero : 1;
  const email = EMAIL.test(q), ids = email ? await idsPeloEmail(q) : null;
  const resultado = email && ids === null ? { data: null, error: true } : await supabase.rpc("admin_usuarios", {
    p_busca: email ? "" : q, p_pagina: pagina, p_ids: ids,
  });
  const dados = resultado.data as { total: number; itens: UsuarioAdmin[] } | null;
  const linkPagina = (n: number) => `${caminho}?${new URLSearchParams({ q, pagina: String(n) })}`;
  if (!resultado.error && dados && !dados.itens.length && pagina > 1) redirect(linkPagina(1));
  const paginas = Math.ceil((dados?.total ?? 0) / POR_PAGINA);

  return <>
    <div className="flex flex-wrap items-baseline justify-between gap-x-2">
      <Titulo>Usuários</Titulo>
      {!resultado.error && dados && <p className="mb-2 text-sm text-texto-suave tabular-nums">
        {inteiro(dados.total)} {dados.total === 1 ? "conta" : "contas"}
      </p>}
    </div>
    <div className="max-[19rem]:[&_input]:placeholder:text-transparent max-[19rem]:[&_label]:not-sr-only">
      <CampoBusca caminho={caminho} valor={q} rotulo="Buscar por nome, e-mail, WhatsApp ou ID" placeholder="Nome, e-mail, WhatsApp ou ID" />
    </div>
    <div className="mt-2 space-y-2 [overflow-wrap:anywhere]">
      {resultado.error || !dados ? (
        <Aviso tipo="erro">
          {email && ids === null ? "A busca por e-mail está indisponível. Tente pelo nome ou WhatsApp." : "Não foi possível consultar os usuários."}
          <a href={linkPagina(pagina)} className={estiloBotaoSec}>Tentar de novo</a>
        </Aviso>
      ) : !dados.itens.length ? (
        <Vazio titulo={q ? "Nenhuma conta encontrada" : "Nenhuma conta cadastrada"}>
          <LinkArea href={q ? caminho : "/admin"} className={estiloBotaoSec}>{q ? "Limpar busca" : "Voltar ao painel"}</LinkArea>
        </Vazio>
      ) : <>
        {q && <LinkArea href={caminho} className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Limpar busca</LinkArea>}
        <ul aria-label="Contas de usuários" className="@container/lista divide-y divide-borda rounded-card border border-borda bg-cartao">
          {dados.itens.map(u => (
            <li key={u.id} className="py-1">
              <a href={`${caminho}/${u.id}`}
                className="grid min-h-toque items-center gap-1 rounded-campo px-3 py-1 hover:bg-fundo @3xs/lista:grid-cols-[minmax(0,1fr)_auto] @3xs/lista:gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-beringela">{u.nome?.trim() || "Sem nome"}</h2>
                  <p className="text-sm text-texto-suave tabular-nums">{u.cidade || "Sem cidade"} · {telefone(u.whatsapp) || "Sem WhatsApp"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 @3xs/lista:flex-col @3xs/lista:items-end">
                  {u.bloqueado ? <Badge variant="destructive">Suspensa</Badge> :
                    <span className="text-legenda text-texto-suave">{u.loja_id ? "Com vitrine" : u.tipo_pessoa === "pj" ? "Pessoa jurídica" : "Pessoa física"}</span>}
                  <span className="inline-flex items-center text-legenda font-semibold text-laranja-escuro">Gerenciar<ChevronRight aria-hidden className="size-4" /></span>
                </div>
              </a>
            </li>
          ))}
        </ul>
        {paginas > 1 && <nav aria-label="Páginas de usuários" className="flex flex-wrap items-center justify-center gap-2">
          {pagina > 1 && <Link href={linkPagina(pagina - 1)} className={estiloBotaoSec}>Anterior</Link>}
          <p className="text-sm text-texto-suave">Página {inteiro(pagina)} de {inteiro(paginas)}</p>
          {pagina < paginas && <Link href={linkPagina(pagina + 1)} className={estiloBotaoSec}>Próxima</Link>}
        </nav>}
      </>}
    </div>
  </>;
}
