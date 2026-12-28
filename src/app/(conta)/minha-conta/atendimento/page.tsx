import { auth } from "@clerk/nextjs/server";
import { LifeBuoy } from "lucide-react";
import { redirect } from "next/navigation";
import { Aviso } from "@/components/conta/aviso";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { ListaAtendimentos } from "@/components/atendimento/lista";
import { ContatoSuporte } from "@/components/paginas/contato-suporte";
import { Botao, classesBotao } from "@/components/ui/botao";
import { listarAtendimentos, paginaAtendimento } from "@/lib/dados/atendimento";
import { contatoEquipe } from "@/lib/dados/paginas";
import { regiaoAtual } from "@/lib/dados/regiao";
import { LINK_AJUDA, LINK_ATENDIMENTO, linkAtendimento } from "@/lib/rotas";
import { createClient } from "@/lib/supabase/server";
import { entrarComVolta } from "@/lib/caminho-pedido";

export const metadata = { title: "Atendimento" };

export default async function AtendimentoConta({ searchParams }: { searchParams: Promise<{ pagina?: string }> }) {
  const { userId } = await auth();
  if (!userId) redirect(await entrarComVolta());
  const pagina = paginaAtendimento((await searchParams).pagina);
  const [atendimentos, contato] = await Promise.all([
    createClient().then(db => listarAtendimentos(db, pagina, userId)).catch(() => null),
    regiaoAtual().catch(() => null)
      .then(regiao => contatoEquipe(regiao?.id ?? null))
      .catch(() => ({ whatsapp: null, email: null, texto: null })),
  ]);
  if (pagina > 1 && atendimentos?.error?.code === "PGRST103") redirect(LINK_ATENDIMENTO);
  const sufixo = pagina > 1 ? `?pagina=${pagina}` : "";
  const vazio = pagina === 1 && atendimentos?.data?.length === 0 && !atendimentos.error;
  return <PaginaConta compacta larga>
    <TopoConta compacto titulo="Atendimento" acao={!vazio && (
      <Botao href={LINK_AJUDA} variante="texto" tamanho="toque" icone={<LifeBuoy />} className="max-w-full px-2">Ajuda</Botao>
    )} />
    <div className="grid min-w-0 items-start gap-3 md:grid-cols-2 md:gap-4">
      <ContatoSuporte contato={contato} />
      {!atendimentos || atendimentos.error ? (
        <Aviso tipo="erro">
          <span>Não foi possível abrir suas conversas.</span>
          <a href={LINK_ATENDIMENTO + sufixo} className={classesBotao("secundario", false, "max-w-full px-2", "toque")}>Tentar de novo</a>
        </Aviso>
      ) : (
        <ListaAtendimentos dados={atendimentos.data ?? []} total={atendimentos.count ?? 0} pagina={pagina} caminho={LINK_ATENDIMENTO}
          link={c => c.anuncio_id ? linkAtendimento(c.id) + sufixo : "/aki?ajuda=whatsapp&atendimento=1"} />
      )}
    </div>
  </PaginaConta>;
}
