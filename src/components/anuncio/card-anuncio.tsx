import { formatarNome } from "@/lib/formatar-nome";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { podeOtimizar } from "@/lib/imagem";
import { ImageOff, ShieldCheck } from "lucide-react";
import { cidadeUf, linkAnuncio, preco, precoAntesValido, quandoCard } from "@/lib/formato";
import type { AnuncioCard } from "@/lib/tipos";
import { Badge } from "@/components/ui/badge";

export type CardAnuncioProps = {
  anuncio: Pick<
    AnuncioCard,
    "id" | "slug" | "titulo" | "preco_centavos" | "cidade" | "capa" | "criado_em" | "destaque" | "vitrine_nome" | "vitrine_selo" | "vitrine_tipo" | "vendedor_pago" | "vendedor_pf_verificado"
  > & { aceita_troca?: boolean; preco_antes_centavos?: number | null; uf?: string | null };
  /** Carrega a foto já (use nos primeiros cards da tela). Padrão: preguiçoso. */
  prioridade?: boolean;
  /** Botão no canto da foto (ex.: favoritar). Fica fora do link para não aninhar. */
  acao?: ReactNode;
  compacto?: boolean;
  horizontal?: boolean;
  voltarHref?: string;
  /** Prévia de revisão: o anúncio ainda pode não ter uma página pública. */
  semLink?: boolean;
  mostrarVendedor?: boolean;
};

// Card do anúncio: foto 4:3 com "Patrocinado" na base
// e o coração no outro; título em até 2 linhas; preço antigo riscado (só se for maior); preço logo abaixo;
// "Hoje, 18:58 · Corrente - PI"; e, bem leve, a loja ou o vendedor verificado. O card inteiro é tocável.
export function CardAnuncio({ anuncio: a, prioridade = false, acao, compacto = false, horizontal = false, voltarHref, semLink = false, mostrarVendedor = true }: CardAnuncioProps) {
  const caminho = linkAnuncio(a.id, a.titulo, a.slug);
  const href = voltarHref ? `${caminho}?${new URLSearchParams({ voltar: voltarHref })}` : caminho;
  const quando = quandoCard(a.criado_em);
  const antes = precoAntesValido(a.preco_antes_centavos, a.preco_centavos);
  const pfVerificado = a.vendedor_pago && a.vitrine_tipo === "pf" && a.vendedor_pf_verificado;
  const fotoHorizontal = "w-20 shrink-0 md:w-48";
  const fotoVertical = "aspect-anuncio w-full";
  const foto = horizontal ? fotoHorizontal : compacto ? `${fotoVertical} max-md:aspect-auto max-md:w-24 max-md:shrink-0 @max-3xs/anunciar:aspect-anuncio @max-3xs/anunciar:w-full` : fotoVertical;
  const conteudo = (
    <>
      <div className={`relative ${foto} @max-2xs/comprador:aspect-anuncio @max-2xs/comprador:w-full ${a.capa ? "bg-cartao" : "bg-selecao"}`}>
        {a.capa ? (
          // A foto preenche o card com recorte central, mantendo a proporção.
          <Image
            src={a.capa}
            alt={compacto ? "" : `Foto de ${formatarNome(a.titulo)}`}
            fill
            sizes={horizontal ? "(width < 18rem) calc(100vw - 1.5rem), (max-width: 767px) 80px, 192px" : compacto ? "(width < 18rem) calc(100vw - 2rem), (max-width: 767px) 96px, (min-width: 1152px) 272px, 33vw" : "(min-width: 1152px) 272px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"}
            priority={prioridade}
            unoptimized={!podeOtimizar(a.capa)}
            className="object-cover"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-texto-suave" aria-label="Sem foto">
            <ImageOff className="size-8" aria-hidden />
          </span>
        )}
        {a.destaque && (
          <Badge variant="featured" className={`absolute bottom-2 left-2 font-semibold ${compacto ? "max-md:hidden" : ""}`}>
            Patrocinado
          </Badge>
        )}
      </div>
      <div className={`flex min-w-0 flex-1 flex-col px-2 py-1.5 md:px-2.5 md:pt-2 md:pb-2.5 ${horizontal ? "md:px-4 md:py-3" : ""} ${compacto ? "max-md:justify-center max-md:px-2" : ""}`}>
        <h3 className={`line-clamp-2 @max-3xs/anunciar:line-clamp-none font-normal text-texto md:text-base md:leading-5 [overflow-wrap:anywhere] ${compacto || horizontal ? "text-base leading-snug" : "text-rotulo leading-4 max-md:mb-auto md:min-h-10"}`}>{formatarNome(a.titulo)}</h3>
        <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 md:mt-1">
          {antes != null && (
            <s className="text-legenda leading-4 text-texto-suave tabular-nums">
              <span className="sr-only">Antes: </span>
              {preco(antes)}
            </s>
          )}
          <span className="text-lg leading-5 font-bold [overflow-wrap:anywhere] text-beringela tabular-nums md:leading-6">
            {antes != null && <span className="sr-only">Agora: </span>}
            {preco(a.preco_centavos)}
          </span>
        </p>
        <span className={`pt-0.5 text-legenda leading-4 text-balance md:pt-1 text-texto-suave [overflow-wrap:anywhere] ${horizontal ? "mt-auto" : "md:mt-auto"} ${compacto ? "max-md:pt-0" : ""}`}>
          {quando && (
            <>
              <time dateTime={a.criado_em} suppressHydrationWarning>{quando}</time>
              {" · "}
            </>
          )}
          {cidadeUf(formatarNome(a.cidade), a.uf)}
          {compacto && a.destaque && <span className="ml-1.5 font-semibold text-beringela md:hidden">Patrocinado</span>}
          {compacto && mostrarVendedor && (pfVerificado || a.vitrine_selo) && (
            <span className="block text-legenda md:hidden">{a.vitrine_selo ? "Loja verificada" : "Vendedor verificado"}</span>
          )}
        </span>
        {!mostrarVendedor ? null : pfVerificado ? (
          <span className={`flex items-start gap-1 text-legenda text-texto-suave ${compacto ? "max-md:hidden" : ""}`}>
            <ShieldCheck className="size-4 shrink-0 text-verde-escuro" aria-hidden />
            <span>Vendedor individual verificado</span>
          </span>
        ) : a.vitrine_tipo === "loja" ? (
          <span className={`flex min-w-0 items-start gap-1 text-legenda text-texto-suave ${compacto ? "max-md:hidden" : ""}`}>
            {a.vitrine_selo && <ShieldCheck className="size-4 shrink-0 text-verde-escuro" aria-hidden />}
            <span className="min-w-0 [overflow-wrap:anywhere]">
              <span className="line-clamp-1">{formatarNome(a.vitrine_nome)}</span>
              {a.vitrine_selo && <span>Loja verificada</span>}
            </span>
          </span>
        ) : null}
      </div>
    </>
  );
  const layout = `flex flex-1 @max-2xs/comprador:flex-col ${horizontal ? "min-h-20 flex-row md:min-h-36" : compacto ? "flex-col max-md:min-h-24 max-md:flex-row @max-3xs/anunciar:flex-col" : "flex-col"}`;

  return (
    <article className="olaki-toque relative flex flex-col overflow-hidden rounded-campo border border-borda bg-cartao transition-colors hover:border-borda-campo md:rounded-card md:shadow-1">
      {semLink ? <div className={layout}>{conteudo}</div> : (
        <Link href={href} prefetch={false} className={`${layout} focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro`}>
          {conteudo}
        </Link>
      )}
      {acao && <div className={`absolute top-1 ${compacto ? "left-1 md:left-auto md:right-1" : "right-1"}`}>{acao}</div>}
    </article>
  );
}
