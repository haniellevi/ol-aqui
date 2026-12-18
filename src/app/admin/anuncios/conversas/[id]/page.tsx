import { notFound } from "next/navigation";
import { Aviso, Titulo } from "@/components/admin/ui";
import { ConversaAtendimento } from "@/components/atendimento/conversa";
import { classesBotao } from "@/components/ui/botao";
import { exigirTela } from "@/lib/admin/equipe";
import { atendimentoCadastro } from "@/lib/dados/atendimento";
import { ehUuid } from "@/lib/formato";
import { origemAnuncio, voltarAnuncios } from "../../origem";
import { LINK_ADMIN_ATENDIMENTOS } from "@/lib/rotas";

export const metadata = { title: "Atendimento de confirmação do WhatsApp" };

export default async function ConversaCadastroAdmin({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string; voltar?: string }>;
}) {
  const { supabase } = await exigirTela("anuncios");
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const { data, error } = await atendimentoCadastro(supabase, { id });
  const { antes, voltar } = await searchParams;
  const destino = voltarAnuncios(voltar);
  const lista = destino.startsWith(LINK_ADMIN_ATENDIMENTOS) ? destino : LINK_ADMIN_ATENDIMENTOS;
  const caminho = `${LINK_ADMIN_ATENDIMENTOS}/${id}${origemAnuncio(lista)}`;
  const retorno = <a href={lista} className={classesBotao("texto", false, "max-w-full px-1 text-sm", "toque")}>Voltar aos atendimentos</a>;
  if (error) return <>{retorno}<Aviso tipo="erro">Não foi possível carregar a conversa. <a href={caminho} className={classesBotao("secundario")}>Tentar de novo</a></Aviso></>;
  if (!data) notFound();

  return <div className="space-y-2 [overflow-wrap:anywhere]">
    {retorno}
    <Titulo sub={data.aguarda_equipe ? "Aguardando resposta da equipe." : "A equipe já respondeu."}>Confirmação do WhatsApp</Titulo>
    <ConversaAtendimento id={id} caminho={caminho} antes={antes} equipe aki={false} cadastro />
  </div>;
}
