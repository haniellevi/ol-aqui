import { auth } from "@clerk/nextjs/server";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MessageSquare, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { ListaConversas } from "@/components/conversas/lista-conversas";
import { AtualizarListaConversas } from "@/components/conversas/atualizar-lista";
import { conversasLigadas, minhasConversas } from "@/lib/dados/conversas";

export const metadata: Metadata = { title: "Conversas" };
export const dynamic = "force-dynamic";

export default async function PaginaConversas() {
  const { userId } = await auth();
  if (!userId) redirect("/entrar?redirect_url=/conversas");
  if (!(await conversasLigadas())) notFound();
  const conversas = await minhasConversas();
  const novas = conversas.filter((c) => c.nao_lidas > 0).length;
  return <PaginaConta>
    <AtualizarListaConversas novas={novas} vazia={conversas.length === 0} />
    <TopoConta titulo="Conversas" acao={novas > 0 && <Badge variant="solid">{novas} {novas === 1 ? "não lida" : "não lidas"}</Badge>} />
    {conversas.length === 0
      ? <Vazio titulo="Nenhuma conversa ainda" icone={<MessageSquare />} className="gap-2 p-3 md:p-4 max-md:[&_[data-slot=empty-icon]]:hidden"
          texto="Para falar com a loja, toque em Conversar no anúncio.">
          <Botao href="/busca" tamanho="acao" larguraTotal icone={<Search />}>Encontrar anúncios</Botao>
        </Vazio>
      : <ListaConversas conversas={conversas} />}
  </PaginaConta>;
}
