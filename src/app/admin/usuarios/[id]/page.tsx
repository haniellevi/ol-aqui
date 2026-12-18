import { ArrowLeft, ChevronDown } from "lucide-react";
import { LinkArea } from "@/components/admin/link-area";
import { notFound } from "next/navigation";
import { clerkClient } from "@clerk/nextjs/server";
import { exigirAdmin } from "@/lib/admin/auth";
import { localidadesGestao } from "@/lib/admin/gestao-dados";
import { idUsuarioValido, type UsuarioAdmin } from "@/lib/admin/gestao";
import { telefone } from "@/lib/formato";
import { Aviso, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao, classesBotao } from "@/components/ui/botao";
import { HistoricoGestao } from "@/components/admin/historico-gestao";
import { FormEmailUsuario, FormSenhaUsuario, FormBloqueioUsuario, FormUsuario } from "../formularios";
import { FormLixeiraConta } from "../../lixeira/formularios";
import type { Lixeira } from "@/lib/admin/lixeira";

export const metadata = { title: "Gerenciar usuário" };

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="group min-w-0 rounded-card border border-borda bg-cartao px-3 open:pb-3">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-beringela [&::-webkit-details-marker]:hidden">
        <h2>{titulo}</h2>
        <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
      </summary>
      <div className="pt-2 [&>section]:m-0 [&>section]:border-0 [&>section]:p-0 [&>section>h2]:hidden">{children}</div>
    </details>
  );
}

export default async function Usuario({ params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await exigirAdmin();
  const { id } = await params;
  if (!idUsuarioValido(id)) notFound();
  const [r, locais, lixeiraR] = await Promise.all([supabase.rpc("admin_usuario", { p_id: id }), localidadesGestao(supabase), supabase.rpc("admin_lixeira")]);
  const contas = (lixeiraR.data as Lixeira | null)?.contas;
  const lixeiraIndisponivel = lixeiraR.error || !contas;
  const naLixeira = contas?.find(c => c.id === id);
  const voltar = <LinkArea href="/admin/usuarios" className={classesBotao("texto", false, "px-1 text-sm", "toque")}>
    <ArrowLeft aria-hidden className="size-4" />Usuários
  </LinkArea>;
  const tentar = <a href={`/admin/usuarios/${id}`} className={classesBotao("texto", false, "justify-self-start px-1 text-sm", "toque")}>Tentar de novo</a>;
  if (r.error || !locais) return <>{voltar}<Aviso tipo="erro">Não foi possível abrir o cadastro.{tentar}</Aviso></>;
  if (!r.data) notFound();
  const u = r.data as UsuarioAdmin;
  let email: string | null = null, acessoDisponivel = false;
  if (!u.revogado) {
    try {
      const c = await (await clerkClient()).users.getUser(id);
      email = c.emailAddresses.find(e => e.id === c.primaryEmailAddressId)?.emailAddress ?? null;
      acessoDisponivel = true;
    } catch { /* A edição do cadastro continua disponível mesmo sem o provedor de acesso. */ }
  }
  return <div className="max-w-xl space-y-2 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      {voltar}
      <Badge variant={u.revogado || u.bloqueado ? "destructive" : naLixeira || lixeiraIndisponivel ? "warning" : "success"}>
        {u.revogado ? "Conta excluída" : naLixeira ? "Na lixeira" : u.bloqueado ? "Conta suspensa" : lixeiraIndisponivel ? "Situação indisponível" : "Acesso liberado"}
      </Badge>
    </div>
    <div>
      <Titulo>{u.nome?.trim() || "Sem nome"}</Titulo>
      <p className="text-sm">{u.tipo_pessoa === "pj" ? "Pessoa jurídica" : "Pessoa física"} · {u.cidade || "Sem cidade"} · {telefone(u.whatsapp) || "Sem WhatsApp"}</p>
      {email && <p className="text-sm">{email}</p>}
      <p className="text-legenda text-texto-suave">ID {u.id}</p>
    </div>
    <div className="flex flex-wrap gap-2">
      {u.loja_id && <Botao variante="secundario" href={`/admin/lojas/${u.loja_id}`} className="max-w-full px-3 text-sm">{u.loja_nome || "Ver vitrine"}</Botao>}
      <Botao variante="secundario" href="/admin/equipe" className="max-w-full px-3 text-sm">Equipe e permissões</Botao>
    </div>
    {u.revogado && <Aviso tipo="erro">Os dados desta conta foram preservados apenas para consulta.</Aviso>}
    <Secao titulo={u.revogado ? "Consultar cadastro" : "Editar cadastro"}>
      <FormUsuario usuario={u} locais={locais} />
    </Secao>
    {!u.revogado && <>
      {acessoDisponivel ? <>
        <Secao titulo="Alterar e-mail de acesso"><FormEmailUsuario id={u.id} email={email} /></Secao>
        <Secao titulo="Definir nova senha"><FormSenhaUsuario id={u.id} /></Secao>
      </> : <Aviso tipo="erro">Não foi possível consultar o acesso. A edição de e-mail e senha está indisponível.{tentar}</Aviso>}
      {!lixeiraIndisponivel && !naLixeira && <Secao titulo={u.bloqueado ? "Reativar conta" : "Suspender conta"}><FormBloqueioUsuario id={u.id} bloqueado={u.bloqueado} /></Secao>}
      {lixeiraIndisponivel ? <Aviso tipo="erro">Não foi possível consultar a lixeira.{tentar}</Aviso> :
        !u.bloqueado && <Secao titulo={naLixeira ? "Restaurar conta" : "Mover conta para a lixeira"}>
          <FormLixeiraConta id={u.id} naLixeira={!!naLixeira} apagarApos={naLixeira?.apagar_apos ?? null} />
        </Secao>}
    </>}
    <Secao titulo="Histórico de alterações">
      <HistoricoGestao db={supabase} tipo="usuario" id={id} />
    </Secao>
  </div>;
}
