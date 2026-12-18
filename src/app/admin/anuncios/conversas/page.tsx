import { redirect } from "next/navigation";
import { Aviso, Titulo, estiloBotaoSec } from "@/components/admin/ui";
import { ListaAtendimentos } from "@/components/atendimento/lista";
import { exigirTela } from "@/lib/admin/equipe";
import { listarAtendimentos, paginaAtendimento } from "@/lib/dados/atendimento";
import { origemAnuncio } from "../origem";
import { LINK_ADMIN_ATENDIMENTOS, linkAdminAnuncio } from "@/lib/rotas";

export const metadata = { title: "Conversas de atendimento" };

export default async function ConversasAdmin({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const { supabase } = await exigirTela("anuncios");
  const pagina = paginaAtendimento((await searchParams).pagina);
  const { data, count, error } = await listarAtendimentos(supabase, pagina);
  if (pagina > 1 && error?.code === "PGRST103") redirect(LINK_ADMIN_ATENDIMENTOS);
  const lista = pagina > 1 ? `${LINK_ADMIN_ATENDIMENTOS}?pagina=${pagina}` : LINK_ADMIN_ATENDIMENTOS;
  const origem = origemAnuncio(lista);
  return <>
    <Titulo sub="Primeiro, as que aguardam resposta da equipe.">Conversas de atendimento</Titulo>
    {error ? <Aviso tipo="erro">Não foi possível carregar as conversas. <a href={lista} className={estiloBotaoSec}>Tentar de novo</a></Aviso> :
      <ListaAtendimentos dados={data ?? []} total={count ?? 0} pagina={pagina} caminho={LINK_ADMIN_ATENDIMENTOS}
        equipe link={c => c.anuncio_id ? `${linkAdminAnuncio(c.anuncio_id)}${origem}#conversa` : `${LINK_ADMIN_ATENDIMENTOS}/${c.id}${origem}`} />}
  </>;
}
