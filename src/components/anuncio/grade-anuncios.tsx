import type { ReactNode } from "react";
import { CardAnuncio, type CardAnuncioProps } from "@/components/anuncio/card-anuncio";
import { MedirAparicoes } from "@/components/anuncio/medir-aparicoes";
import type { PaginaAparicao } from "@/lib/metricas/aparicoes";

// Grade de cards: 2 colunas no celular, 3 no tablet, 4 a 5 no computador.
export function GradeAnuncios({
  anuncios,
  id,
  vazio,
  prioridade = 2,
  acao,
  className = "",
  medirEm,
  medirDesde = 0,
  compacto = false,
  horizontal = false,
  voltarHref,
  mostrarVendedor = true,
}: {
  id?: string;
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
  /** Quantos cards já vieram antes desta grade na mesma tela (a 2ª grade do Início usa 6). */
  medirDesde?: number;
  compacto?: boolean;
  horizontal?: boolean;
  voltarHref?: string;
  mostrarVendedor?: boolean;
}) {
  if (anuncios.length === 0) return <>{vazio ?? null}</>;
  const colunas = horizontal ? "grid-cols-1 gap-2 md:gap-3" : compacto
    // compacto: lista de uma coluna no celular (escolha "Lista" da busca); o Início usa a grade normal.
    ? "grid-cols-1 gap-2 md:grid-cols-3 md:gap-3 lg:grid-cols-4 xl:grid-cols-5"
    : "grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5";
  return (
    <>
      {medirEm && <MedirAparicoes pagina={medirEm} ids={anuncios.map((a) => a.id)} desde={medirDesde} />}
      <ul id={id} className={`grade-produtos grid ${colunas} ${className}`}>
        {anuncios.map((a, i) => (
          <li key={a.id} className="flex min-w-0">
            <div className="flex w-full flex-col [&>article]:flex-1">
              <CardAnuncio anuncio={a} prioridade={i < prioridade} acao={acao?.(a)} compacto={compacto} horizontal={horizontal} voltarHref={voltarHref} mostrarVendedor={mostrarVendedor} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
