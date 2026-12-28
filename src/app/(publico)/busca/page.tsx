import type { Metadata } from "next";
import Link from "next/link";
import { categoriaPorSlug } from "@/lib/dados/categorias";
import { Voltar } from "@/components/ui/voltar";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Listagem } from "@/components/busca/listagem";
import type { ParametrosUrl } from "@/components/busca/parametros";
import { MarcarBusca } from "@/components/busca/marcar-busca";
import { IaDaBusca } from "@/components/busca/ia-da-busca";
import { comParametros } from "@/components/busca/parametros";

// T5 · Resultado da busca. Sempre montada na hora (resultado atual).
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<ParametrosUrl> };

function texto(v: string | string[] | undefined) {
  return ((Array.isArray(v) ? v[0] : v) ?? "").trim().slice(0, 120);
}

/** O que a pessoa digitou: se a busca foi "entendida" (ia=...), é o texto original e não o que sobrou. */
function termo(sp: ParametrosUrl) {
  return texto(sp.ia) || texto(sp.q);
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = termo(await searchParams);
  return {
    title: q ? `${q}: anúncios` : "Buscar anúncios",
    description: q ? `Anúncios de ${q} na sua região no Mercado da Região.` : "Busque o que você precisa na sua região.",
    robots: { index: false, follow: true },
  };
}

export default async function PaginaBusca({ searchParams }: Props) {
  const sp = await searchParams;
  // A busca comum aparece na hora. A busca que entende (JEV) chega depois, pelo componente IaDaBusca,
  // e nunca faz a pessoa esperar aqui.
  const digitado = texto(sp.q);
  const q = termo(sp);
  const naoAchei = texto(sp.nao_achei);
  const palavrasSoPelo = texto(sp.limpo) || texto(sp.q) || naoAchei;
  const entendeu = !!texto(sp.ia);
  const slug = (Array.isArray(sp.categoria) ? sp.categoria[0] : sp.categoria)?.trim().toLowerCase() ?? "";
  const categoria = slug ? await categoriaPorSlug(slug) : null;

  return (
    <>
      <Listagem
        caminho="/busca"
        sp={sp}
        categoria={categoria}
        categoriaPeloEndereco={false}
        termoDigitado={entendeu ? q : undefined}
        topo={
          <>
            <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-start md:gap-4">
              <Voltar compacto />
              <h1 className="sr-only md:not-sr-only md:text-titulo md:font-semibold md:[overflow-wrap:anywhere]">{q ? `Resultados para “${q}”` : "Buscar anúncios"}</h1>
              <div className="min-w-0 flex-1 basis-40 md:w-full md:basis-auto"><CampoBusca valor={q} manter={sp} sugestoes /></div>
            </div>
            {digitado && !sp.ia && !sp.sem_ia && (
              <IaDaBusca termo={digitado} cidade={typeof sp.cidade === "string" ? sp.cidade : undefined} ordem={typeof sp.ordem === "string" ? sp.ordem : undefined} visualizacao={typeof sp.visualizacao === "string" ? sp.visualizacao : undefined} />
            )}
            {entendeu && naoAchei && (
              <p className="flex flex-wrap items-center justify-between gap-x-2 text-sm text-texto-suave">
                Não achei “{naoAchei}”. Mostrando {categoria ? categoria.categoria.nome.toLowerCase() : "os anúncios"}.
                <Link
                  href={comParametros("/busca", sp, { nao_achei: null })}
                  className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-laranja-escuro"
                >
                  Tirar essa palavra
                </Link>
              </p>
            )}
            {entendeu && (
              <p className="flex flex-wrap items-center justify-between gap-x-2 text-sm text-texto-suave">
                Filtros automáticos
                <Link
                  href={comParametros("/busca", { q: palavrasSoPelo, sem_ia: "1", visualizacao: sp.visualizacao })}
                  className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-laranja-escuro"
                >
                  Buscar só pelas palavras
                </Link>
              </p>
            )}
          </>
        }
      />
      {q && <MarcarBusca termo={q} />}
    </>
  );
}
