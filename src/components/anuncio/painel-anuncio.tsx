"use client";

import { useEffect, useRef } from "react";
import { Clock, MapPin, Repeat, ShieldAlert, X } from "lucide-react";
import { BarraContato } from "@/app/(anuncio-publico)/anuncio/[idslug]/barra-contato";
import { DescricaoAnuncio } from "@/app/(anuncio-publico)/anuncio/[idslug]/descricao";
import { Galeria } from "@/app/(anuncio-publico)/anuncio/[idslug]/galeria";
import { registrarEvento } from "@/app/(anuncio-publico)/anuncio/[idslug]/actions";
import { useEscolha } from "@/components/anuncio/escolha-anuncio";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { buttonVariants } from "@/components/ui/button-variants";
import { Skeleton } from "@/components/ui/skeleton";
import { CartaoVendedor } from "@/components/vitrine/cartao-vendedor";
import { preco, tempoRelativo } from "@/lib/formato";
import type { ResumoAnuncio } from "@/lib/resumo-anuncio";
import { cn } from "@/lib/utils";
import { guardarVisto } from "@/lib/vistos";

// Painel do anúncio (DESIGN.md, seção 9): resumo do anúncio escolhido, ao lado da lista do Início, só de
// 1024 px para cima. Montado com as peças da página do anúncio. Sem coração, sem laranja e com um só
// WhatsApp. Abaixo de 1024 px fica escondido pelo CSS, e o card volta a abrir a página inteira.

/** Fechado, ou fora de `EscolhaAnuncio`, não desenha nada. */
export function PainelAnuncio({ className, exemplo = false }: {
  className?: string;
  /** Página de exemplo (/demo/design): não conta visualização nem guarda em "Vistos há pouco". */
  exemplo?: boolean;
}) {
  const contexto = useEscolha();
  const escolha = contexto?.escolha ?? null;
  const contado = useRef(0);

  // Uma visualização por abertura, sem palavra de busca, e o card vai para "Vistos há pouco".
  // O banco ignora repetição do mesmo visitante; a visita do próprio dono não conta.
  useEffect(() => {
    if (exemplo || escolha?.fase !== "pronto" || contado.current === escolha.pedido) return;
    contado.current = escolha.pedido;
    const { resumo } = escolha.resposta;
    if (resumo.e_dono) return;
    void registrarEvento(resumo.id, "visualizacao", null).catch(() => undefined);
    guardarVisto(resumo.visto);
  }, [escolha, exemplo]);

  if (!contexto || !escolha) return null;
  const { fechar, tentarDeNovo, painel } = contexto;
  const completo = (
    <Botao href={escolha.href} variante="secundario" tamanho="toque" className="w-full">
      Ver anúncio completo
    </Botao>
  );

  return (
    <aside
      ref={painel}
      tabIndex={-1}
      aria-label="Anúncio escolhido"
      aria-busy={escolha.fase === "buscando"}
      className={cn(
        "hidden min-w-0 flex-col rounded-card border border-borda bg-cartao lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto [scrollbar-width:thin]",
        "focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro",
        className,
      )}
    >
      <div className="sticky top-0 z-10 flex justify-end rounded-t-card bg-cartao">
        <button
          type="button"
          onClick={fechar}
          aria-label="Fechar anúncio"
          // Botão oficial só com ícone, de 44 px (o mesmo "fechar" do Dialog).
          className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "focus-visible:-outline-offset-3")}
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>

      <div className="flex min-w-0 flex-col gap-3 px-3 pb-3">
        {escolha.fase === "buscando" && (
          <div role="status" className="flex flex-col gap-3">
            <span className="sr-only">Abrindo o anúncio</span>
            <Skeleton className="aspect-[4/3] w-full rounded-card" />
            <Skeleton className="h-6 w-4/5" />
            <Skeleton className="h-8 w-2/5" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-12 w-full rounded-card" />
            <Skeleton className="h-12 w-full rounded-campo" />
          </div>
        )}

        {escolha.fase === "erro" && (
          <>
            <p role="alert" className="text-base">Não foi possível abrir este anúncio.</p>
            <Botao variante="secundario" tamanho="toque" className="w-full" onClick={tentarDeNovo}>
              Tentar de novo
            </Botao>
            <Botao href={escolha.href} variante="texto" tamanho="toque" className="w-full">
              Ver anúncio completo
            </Botao>
          </>
        )}

        {escolha.fase === "fora_do_ar" && (
          <>
            <p role="status" className="text-base">Este anúncio saiu do ar.</p>
            <Botao variante="secundario" tamanho="toque" className="w-full" onClick={fechar}>
              Fechar anúncio
            </Botao>
          </>
        )}

        {escolha.fase === "pronto" && (
          <Resumo
            // Outro anúncio: galeria e descrição começam do zero.
            key={escolha.resposta.resumo.id}
            resumo={escolha.resposta.resumo}
            href={escolha.href}
            logado={escolha.resposta.logado}
            conversas={escolha.resposta.conversas}
            completo={completo}
          />
        )}
      </div>
    </aside>
  );
}

function Resumo({ resumo: r, href, logado, conversas, completo }: {
  resumo: ResumoAnuncio;
  /** Endereço do card (com a volta para a lista): depois de entrar, a pessoa cai no anúncio e o "Voltar" leva ao Início. */
  href: string;
  logado: boolean;
  conversas: boolean;
  completo: React.ReactNode;
}) {
  const quando = tempoRelativo(r.criado_em);
  return (
    <>
      <Galeria fotos={r.fotos} titulo={r.titulo} proporcao="4:3" />

      <header className="flex min-w-0 flex-col gap-1.5">
        <h2 className="text-titulo font-semibold text-beringela [overflow-wrap:anywhere]">{r.titulo}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-3xl font-bold text-beringela tabular-nums">{preco(r.preco_centavos)}</p>
          {r.destaque && <Badge variant="featured" className="font-semibold">Patrocinado</Badge>}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-texto-suave">
          {r.cidade && (
            <span className="inline-flex max-w-full min-w-0 items-center gap-1">
              <MapPin className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{[r.bairro, r.cidade].filter(Boolean).join(", ")}</span>
            </span>
          )}
          {quando && (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4" aria-hidden />
              Publicado{" "}
              <time dateTime={r.criado_em} suppressHydrationWarning>{quando}</time>
            </span>
          )}
          {r.aceita_troca && (
            <span className="inline-flex items-center gap-1 font-semibold text-verde-escuro">
              <Repeat className="size-4 shrink-0" aria-hidden /> Aceita troca
            </span>
          )}
        </p>
      </header>

      <CartaoVendedor v={r.vendedor} />

      {r.e_dono ? (
        <Botao href="/minha-conta/anuncios" variante="secundario" tamanho="toque" className="w-full">
          Este anúncio é seu: ver Meus anúncios
        </Botao>
      ) : (
        <BarraContato
          anuncioId={r.id}
          whatsappHref={r.whatsappHref}
          podeFavoritar={false}
          favoritoInicial={null}
          logado={logado}
          entrarHref={`/entrar?redirect_url=${encodeURIComponent(href || r.caminho)}`}
          conversar={conversas}
        />
      )}

      {r.descricao && (
        <section aria-label="Descrição" className="flex flex-col gap-1">
          <h3 className="text-base font-semibold">Descrição</h3>
          <DescricaoAnuncio texto={r.descricao} />
        </section>
      )}

      <Alert variant="warning" role="note" aria-label="Dica de segurança" className="flex gap-2 text-sm">
        <ShieldAlert className="mt-0.5 size-5 shrink-0 text-aviso" aria-hidden />
        <p>
          <strong className="font-semibold">Nunca pague nada antes de ver o produto.</strong> Desconfie de preço muito abaixo do normal e
          combine a entrega em lugar movimentado.
        </p>
      </Alert>

      {completo}
    </>
  );
}
