import { formatarNome } from "@/lib/formatar-nome";
import { auth } from "@clerk/nextjs/server";
import { notFound, redirect } from "next/navigation";
import { Aviso } from "@/components/conta/aviso";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { ConversaAtendimento } from "@/components/atendimento/conversa";
import { classesBotao } from "@/components/ui/botao";
import { meuAtendimento, paginaAtendimento } from "@/lib/dados/atendimento";
import { ehUuid } from "@/lib/formato";
import { LINK_ATENDIMENTO, linkAtendimento } from "@/lib/rotas";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Conversa privada" };

export default async function ConversaConta({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string; pagina?: string }>;
}) {
  const { userId } = await auth();
  if (!userId) redirect("/entrar");
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const { antes, pagina } = await searchParams;
  const numero = paginaAtendimento(pagina);
  const sufixo = numero > 1 ? `?pagina=${numero}` : "";
  const voltar = LINK_ATENDIMENTO + sufixo;
  const caminho = linkAtendimento(id) + sufixo;
  const resultado = await createClient().then(db => meuAtendimento(db, id, userId)).catch(() => null);
  if (!resultado || resultado.error) return <PaginaConta compacta>
    <TopoConta compacto titulo="Conversa privada" voltar={voltar} textoVoltar="Atendimento" />
    <Aviso tipo="erro">
      <span>Não foi possível abrir a conversa.</span>
      <a href={caminho} className={classesBotao("secundario", false, "max-w-full px-2", "toque")}>Tentar de novo</a>
    </Aviso>
  </PaginaConta>;
  const { data } = resultado;
  if (!data) notFound();
  if (!data.anuncio_id) redirect("/aki?ajuda=whatsapp&atendimento=1");
  return <PaginaConta compacta>
    <TopoConta compacto titulo={formatarNome(data.anuncios?.titulo) || "Anúncio sem título"}
      texto={data.aguarda_equipe ? "Aguardando resposta da equipe." : "Atendimento privado"}
      voltar={voltar} textoVoltar="Atendimento" />
    <ConversaAtendimento id={id} caminho={caminho} antes={antes} aki={data.aki_ativo} />
  </PaginaConta>;
}
