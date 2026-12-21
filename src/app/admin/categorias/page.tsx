import { ChevronDown, Plus, Tags } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { lerCategorias, lerCategoriasSugeridas, maesPossiveis } from "@/lib/admin/cadastros";
import { inteiro } from "@/lib/admin/formato";
import { nomeDoNivel } from "@/lib/categorias-arvore";
import { LINK_ADMIN_CATEGORIAS, LINK_ADMIN_CATEGORIAS_IA, LINK_ADMIN_CATEGORIAS_SUGERIDAS, linkAdminCategoria } from "@/lib/rotas";
import type { CategoriaAdminArvore } from "@/lib/tipos-cadastros";
import { Aviso, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao, classesBotao } from "@/components/ui/botao";
import { IconeCategoria } from "@/components/ui/icone-categoria";
import { Vazio } from "@/components/ui/vazio";
import { BotoesOrdem, FormNovaCategoria } from "./formularios";

export const metadata = { title: "Categorias e campos" };

function ListaCategorias({ itens, maeEscondida = false }: { itens: CategoriaAdminArvore[]; maeEscondida?: boolean }) {
  return (
    <ul className="divide-y divide-borda">
      {itens.map((c, i) => {
        const filhas = c.subcategorias.length;
        return (
          <li key={c.id}>
            <details>
              <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 px-2 py-2 hover:bg-fundo @3xs/area:px-3 [&::-webkit-details-marker]:hidden [details[open]>&]:bg-selecao [details[open]>&>svg:last-child]:rotate-180">
                <IconeCategoria nome={c.icone} className="hidden size-5 shrink-0 text-beringela @3xs/area:block" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-beringela">
                    <span><span className="sr-only">{nomeDoNivel(c.nivel)} · </span>{c.nome}</span>
                    {!c.ativa && <Badge variant="secondary">Escondida</Badge>}
                    {c.ativa && maeEscondida && <Badge variant="secondary">Escondida pela principal</Badge>}
                  </span>
                  <span className="flex flex-wrap gap-x-2 text-legenda text-texto-suave">
                    <span>{inteiro(c.anuncios_ativos)} {c.anuncios_ativos === 1 ? "anúncio no ar" : "anúncios no ar"}</span>
                    {filhas > 0 ? (
                      <span>{inteiro(filhas)} {filhas === 1 ? "subcategoria" : "subcategorias"}</span>
                    ) : c.pai_id && (
                      <span>{inteiro(c.campos.length)} {c.campos.length === 1 ? "campo" : "campos"}</span>
                    )}
                  </span>
                </span>
                <ChevronDown aria-hidden className="size-4 shrink-0 text-beringela" />
              </summary>
              <div className="flex flex-wrap items-start gap-2 p-2">
                <a href={linkAdminCategoria(c.id)} aria-label={`Editar ${c.nome}`} className={classesBotao("secundario", false, "px-3 text-sm", "toque")}>Editar</a>
                {itens.length > 1 && <BotoesOrdem id={c.id} nome={c.nome} primeiro={i === 0} ultimo={i === itens.length - 1} />}
              </div>
              {filhas > 0 && (
                <div className="border-l-2 border-borda md:ml-6 @3xs/area:max-md:ml-3">
                  <ListaCategorias itens={c.subcategorias} maeEscondida={maeEscondida || !c.ativa} />
                </div>
              )}
            </details>
          </li>
        );
      })}
    </ul>
  );
}

export default async function CategoriasPage() {
  const { supabase } = await exigirAdmin();
  const [{ arvore, todas, falhou }, { grupos, falhou: falhouSugeridas }] = await Promise.all([
    lerCategorias(supabase),
    lerCategoriasSugeridas(supabase),
  ]);
  const contagem = falhouSugeridas ? "" : ` (${inteiro(grupos.reduce((soma, g) => soma + g.quantidade, 0))})`;

  return (
    <>
      <Titulo>Categorias e campos</Titulo>
      <div className="space-y-2">
        <div className="flex flex-wrap items-start gap-2">
          <Botao href={LINK_ADMIN_CATEGORIAS_SUGERIDAS} variante="texto" tamanho="toque" className="max-w-full px-1 text-legenda min-[22rem]:text-sm">
            <span className="sr-only md:not-sr-only">Categorias sugeridas{contagem}</span>
            <span aria-hidden className="md:hidden">Sugeridas{contagem}</span>
          </Botao>
          <Botao href={LINK_ADMIN_CATEGORIAS_IA} variante="texto" tamanho="toque" className="px-1 text-legenda min-[22rem]:text-sm">
            Acertos da IA
          </Botao>
          {!falhou && (
            <details open={!arvore.length} className="max-w-full open:w-full open:rounded-card open:border open:border-borda open:bg-cartao open:p-3 @max-3xs/area:open:px-2">
              <summary className={classesBotao("secundario", false, "max-w-full cursor-pointer list-none px-2 text-legenda min-[22rem]:text-sm [&::-webkit-details-marker]:hidden", "toque")}>
                <Plus aria-hidden className="hidden min-[22rem]:inline" />
                Nova categoria
              </summary>
              <FormNovaCategoria principais={maesPossiveis(todas)} />
            </details>
          )}
        </div>
        {falhouSugeridas && <Aviso tipo="erro">Não foi possível contar as sugestões. Abra Sugeridas para tentar de novo.</Aviso>}
        {falhou ? (
          <Vazio titulo="Não conseguimos abrir as categorias" texto="Confira a internet e tente de novo.">
            <Botao href={LINK_ADMIN_CATEGORIAS} variante="secundario" larguraTotal>
              Tentar de novo
            </Botao>
          </Vazio>
        ) : !arvore.length ? (
          <Vazio titulo="Nenhuma categoria ainda" texto="Use o formulário acima para criar a primeira." icone={<Tags />} />
        ) : (
          <section className="rounded-card border border-borda bg-cartao" aria-label="Categorias">
            <ListaCategorias itens={arvore} />
          </section>
        )}
      </div>
    </>
  );
}
