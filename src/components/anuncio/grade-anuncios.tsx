import type { ReactNode } from "react";
import { CardAnuncio, type CardAnuncioProps } from "@/components/anuncio/card-anuncio";
import { CardEscolhivel } from "@/components/anuncio/escolha-anuncio";
import { MedirAparicoes } from "@/components/anuncio/medir-aparicoes";
import type { PaginaAparicao } from "@/lib/metricas/aparicoes";

// Grade de cards: 2 colunas no celular, 3 no tablet, 4 a 5 no computador.
export function GradeAnuncios({
  anuncios,
  vazio,
  prioridade = 2,
  acao,
  className = "",
  medirEm,
  compacto = false,
  horizontal = false,
  voltarHref,
  escolhivel = false,
}: {
  anuncios: CardAnuncioProps["anuncio"][];
  /** O que mostrar quando não há anúncios (ex.: <Vazio ...>). */
  vazio?: ReactNode;
  /** Quantos primeiros cards carregam a foto na hora (o resto é preguiçoso). */
  prioridade?: number;
  /** Botão no canto de cada card (ex.: favoritar). Só funciona quando o componente pai é do servidor. */
  acao?: (anuncio: CardAnuncioProps["anuncio"]) => ReactNode;
  className?: string;
  /** Onde a lista aparece (conta as aparições no painel do dono e do administrador). */
  medirEm?: PaginaAparicao;
  compacto?: boolean;
  horizontal?: boolean;
  voltarHref?: string;
  /** Início no computador: o clique no card abre o painel ao lado (precisa estar dentro de `EscolhaAnuncio`). */
  escolhivel?: boolean;
}) {
  if (anuncios.length === 0) return <>{vazio ?? null}</>;
  const colunas = horizontal ? "grid-cols-1 gap-2 md:gap-3" : compacto
    // compacto: lista de uma coluna no celular (escolha "Lista" da busca); o Início usa a grade normal.
    ? "grid-cols-1 gap-1.5 md:grid-cols-3 md:gap-3 lg:grid-cols-4 xl:grid-cols-5"
    : "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5";
  return (
    <>
      {medirEm && <MedirAparicoes pagina={medirEm} ids={anuncios.map((a) => a.id)} />}
      <ul className={`grid ${colunas} ${className}`}>
        {anuncios.map((a, i) => (
          <li key={a.id} className="flex">
            {escolhivel ? (
              <CardEscolhivel id={a.id}>
                <CardAnuncio anuncio={a} prioridade={i < prioridade} acao={acao?.(a)} compacto={compacto} horizontal={horizontal} voltarHref={voltarHref} />
              </CardEscolhivel>
            ) : (
              <div className="flex w-full flex-col [&>article]:flex-1">
                <CardAnuncio anuncio={a} prioridade={i < prioridade} acao={acao?.(a)} compacto={compacto} horizontal={horizontal} voltarHref={voltarHref} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
