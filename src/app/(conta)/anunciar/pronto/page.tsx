import { auth } from "@clerk/nextjs/server";
import { ConcluirAssistente } from "@/components/assistente/retomar";
import { tentativaAssistente } from "@/lib/assistente";
import { createClient } from "@/lib/supabase/server";
import { formatarNome } from "@/lib/formatar-nome";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CheckCircle2, ChevronDown, Clock, Eye, MessageCircle, Sparkles } from "lucide-react";
import { anuncioDaLoja } from "@/lib/dados/anuncios";
import { contaDaLoja } from "@/lib/dados/conta";
import { ehUuid, linkAnuncio, urlAbsoluta } from "@/lib/formato";
import { Botao } from "@/components/ui/botao";
import { AvisarSino } from "@/components/premiado/avisar-sino";
import { BotaoNovoRascunho } from "@/components/anunciar/botao-novo-rascunho";
import { urlPasso } from "@/components/anunciar/passos";
import { linkDestacar } from "@/lib/rotas";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Situação do anúncio" };

type Params = Promise<{ id?: string | string[]; status?: string | string[]; assistente?: string }>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

// T23 · "Seu anúncio está no ar" (ou "em análise", quando o filtro automático segurou).
export default async function PaginaPronto({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const id = um(sp.id);
  if (!id) redirect("/minha-conta/anuncios");
  if (!ehUuid(id)) notFound();
  const anuncio = await anuncioDaLoja(id);
  if (!anuncio) notFound();
  const tentativa = tentativaAssistente(sp.assistente);
  const { userId } = tentativa ? await auth() : { userId: null };
  const conclusao = tentativa && userId ? <ConcluirAssistente dono={userId} tentativa={tentativa} anuncioId={id} /> : null;
  const verificacao = userId ? await createClient().then((db) => db.rpc("minha_verificacao_loja")) : null;
  const acompanhar = Array.isArray(verificacao?.data) && verificacao.data[0]?.estado === "pendente";
  // A situação vem da loja, inclusive quando a URL indica outro estado.
  const montagem = anuncio.status === "rascunho" && Boolean(anuncio.pronto_em);
  const emAnalise = anuncio.status === "em_analise";
  const ativo = anuncio.status === "ativo";
  if (!montagem && !ativo && !emAnalise) redirect(urlPasso("revisar", anuncio.id, anuncio.status !== "rascunho", false, tentativa));

  // P5b: Destacar é pago e fica com o dono da loja.
  const ajudante = ativo && (await contaDaLoja(false, anuncio.vitrine_id))?.ajudante === true;
  const titulo = formatarNome(anuncio.titulo);
  const link = linkAnuncio(anuncio.id, anuncio.titulo, anuncio.slug);
  const compartilhar = ativo ? `https://wa.me/?text=${encodeURIComponent(`Olha o que estou vendendo no Mercado da Região: *${titulo || "meu anúncio"}* ${urlAbsoluta(link)}`)}` : "";

  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 px-4 py-4 sm:px-6 sm:py-7">
      {conclusao}
      {ativo && <AvisarSino />}
      <header className="flex flex-col gap-1">
        <h1 className="flex items-center gap-2 text-titulo font-semibold text-beringela">
          {ativo ? <CheckCircle2 className="size-6 shrink-0 text-verde-escuro" aria-hidden /> : <Clock className="size-6 shrink-0 text-aviso" aria-hidden />}
          {ativo ? "Seu anúncio está no ar" : montagem ? "Produto pronto" : "Seu anúncio está em análise"}
        </h1>
        {titulo && <p className="text-base [overflow-wrap:anywhere] text-texto-suave">{titulo}</p>}
      </header>
      {montagem && <p className="text-sm">Este produto vai ao ar quando o dono aceitar a loja e a equipe concluir a conferência.</p>}
      {emAnalise && (
        <div className="grid gap-2">
          <p className="text-sm">A equipe precisa conferir o anúncio antes da publicação. Acompanhe em Meus anúncios.</p>
          {anuncio.motivo_analise && (
            <Alert variant="warning" role="note">
              <strong>Motivo:</strong> {anuncio.motivo_analise}
            </Alert>
          )}
        </div>
      )}
      <div className="grid gap-2">
        {ativo ? (
          <>
            <Botao tamanho="acao" href={link} icone={<Eye />}>Ver anúncio</Botao>
            <Botao tamanho="acao" href={compartilhar} variante="secundario" icone={<MessageCircle />} target="_blank" rel="noopener noreferrer">
              Compartilhar no WhatsApp
            </Botao>
          </>
        ) : (
          <Botao tamanho="acao" href="/minha-conta/anuncios">{montagem ? "Ver produtos da loja" : "Ver meus anúncios"}</Botao>
        )}
        {emAnalise && (
          <Botao tamanho="toque" href={urlPasso("revisar", anuncio.id, true, false, tentativa)} variante="secundario">
            Revisar anúncio
          </Botao>
        )}
        <BotaoNovoRascunho variante="secundario" texto={montagem ? "Cadastrar outro" : "Anunciar outro"} />
        {ativo && !ajudante && (
          <>
            <details className="group border-t border-borda">
              <summary className="flex min-h-toque cursor-pointer items-center justify-between gap-2 text-base font-semibold text-beringela">
                Criar produto parecido
                <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
              </summary>
              <div className="grid gap-2 pb-2">
                <p className="text-sm text-texto-suave">O rascunho já traz o título e a categoria. Confira fotos, preço e localização antes de publicar.</p>
                <BotaoNovoRascunho variante="secundario" parecidoDe={anuncio.id} texto="Criar novo rascunho parecido" />
              </div>
            </details>
            <Botao tamanho="toque" href={linkDestacar(anuncio.id)} variante="texto" icone={<Sparkles />}>
              Destacar anúncio
            </Botao>
          </>
        )}
        {ativo && tentativa && <Botao tamanho="toque" href="/minha-conta/anuncios" variante="texto">Meus anúncios</Botao>}
        {acompanhar && <Botao tamanho="toque" href="/minha-conta/loja" variante="texto">Acompanhar verificação</Botao>}
      </div>
    </main>
  );
}
