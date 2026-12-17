import Link from "next/link";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { lerCategorias, nomeAdmin } from "@/lib/admin/cadastros";
import { inteiro, quando } from "@/lib/admin/formato";
import { PERIODOS_ACERTOS, chanceEmTexto, lerAcertosIA, periodoAcertos, porcentagem } from "@/lib/admin/acertos-ia";
import { LINK_ADMIN_CATEGORIAS, LINK_ADMIN_CATEGORIAS_IA, linkAdminAnuncio } from "@/lib/rotas";
import { Aviso, Cartao, Numero, Titulo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";
import { Vazio } from "@/components/ui/vazio";

export const metadata = { title: "Acertos da IA" };
export const dynamic = "force-dynamic";

// Categorias · Etapa 2: onde a IA (JEV) erra ao sugerir a categoria no Anunciar.
// Conta só anúncios em que a IA respondeu e a pessoa salvou a categoria. Os números vêm da função
// admin_acertos_categoria_ia, que confere no banco se é administrador.

export default async function AcertosIAPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const dias = periodoAcertos((await searchParams).dias);
  const { supabase } = await exigirAdmin();
  const [r, { todas, falhou }] = await Promise.all([lerAcertosIA(supabase, dias), lerCategorias(supabase)]);

  const porId = new Map(todas.map((c) => [c.id, c]));
  const nome = (id: string) => {
    const c = porId.get(id);
    return c ? nomeAdmin(porId, c) : "Categoria apagada";
  };

  return (
    <>
      <Link href={LINK_ADMIN_CATEGORIAS} className="inline-flex min-h-toque items-center gap-2 text-sm font-semibold text-laranja-escuro">
        <ArrowLeft className="size-5" aria-hidden />
        Categorias
      </Link>
      <Titulo sub="Como as sugestões da IA se comparam à categoria escolhida no anúncio.">Acertos da IA</Titulo>

      <nav aria-label="Período" className="mb-2 flex flex-wrap gap-2">
        {PERIODOS_ACERTOS.map((p) => (
          <Chip key={p} href={`${LINK_ADMIN_CATEGORIAS_IA}?dias=${p}`} prefetch={false} ativo={p === dias} tamanho="toque">
            {p} dias
          </Chip>
        ))}
      </nav>

      {!r || falhou ? (
        <>
          <Aviso tipo="erro">{!r ? "Não conseguimos abrir os acertos da IA." : "Não conseguimos abrir as categorias."}</Aviso>
          <Botao href={`${LINK_ADMIN_CATEGORIAS_IA}?dias=${dias}`} variante="texto" tamanho="toque">Tentar de novo</Botao>
        </>
      ) : r.total === 0 ? (
        <Vazio titulo="Sem escolhas neste período" texto="Escolha outro período para conferir as sugestões.">
          <Botao href={LINK_ADMIN_CATEGORIAS} variante="secundario" larguraTotal>Voltar às categorias</Botao>
        </Vazio>
      ) : (
        <div className="space-y-2 [overflow-wrap:anywhere]">
          <div className="grid gap-2 min-[19rem]:grid-cols-2 xl:grid-cols-4">
            <Numero rotulo="Acertou na 1ª sugestão" valor={porcentagem(r.acertou_1, r.total)} detalhe={`${inteiro(r.acertou_1)} de ${inteiro(r.total)}`} />
            <Numero rotulo="Acertou entre as 3" valor={porcentagem(r.acertou_3, r.total)} detalhe={`${inteiro(r.acertou_3)} de ${inteiro(r.total)}`} />
            <Numero rotulo="Escolheram outra" valor={inteiro(r.total - r.acertou_1)} detalhe="diferente da 1ª sugestão" />
            <Numero rotulo="IA sem sugestão" valor={inteiro(r.sem_sugestao)} detalhe="conta como erro" />
          </div>

          <Cartao>
            <h2 className="mb-2 text-base font-semibold text-beringela">Escolhas diferentes da primeira sugestão</h2>
            {r.erros.length === 0 ? (
              <p className="text-sm text-texto-suave">Neste período, todo mundo ficou com a 1ª sugestão.</p>
            ) : (
              <>
                {r.total - r.acertou_1 > r.erros.length && (
                  <p className="mb-2 text-legenda text-texto-suave">Os {inteiro(r.erros.length)} casos mais recentes.</p>
                )}
                <ul className="divide-y divide-borda">
                  {r.erros.map((e) => (
                    <li key={e.anuncio_id} className="text-sm">
                      <details className="group">
                        <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 py-2 [&::-webkit-details-marker]:hidden">
                          <span className="grid min-w-0 flex-1 grid-cols-1 gap-x-2 text-legenda text-texto-suave md:grid-cols-3 md:items-center">
                            <span className="text-sm font-semibold text-beringela">{e.texto}</span>
                            <span>Escolha · {nome(e.escolhida_id)}</span>
                            <span>{quando(e.escolhida_em)} · {e.entre_as_3 ? "Entre as 3" : "Fora das 3"}</span>
                          </span>
                          <ChevronDown aria-hidden className="size-4 shrink-0 text-beringela group-open:rotate-180" />
                        </summary>
                        <p className="font-semibold text-beringela">Sugestões da IA</p>
                        {e.sugestoes.length ? (
                          <ol className="list-decimal pl-5">
                            {e.sugestoes.map((s) => (
                              <li key={s.id}>
                                {nome(s.id)} <span className="text-texto-suave">({chanceEmTexto(s.chance)})</span>
                              </li>
                            ))}
                          </ol>
                        ) : "Nenhuma sugestão"}
                        <Botao href={linkAdminAnuncio(e.anuncio_id)} variante="texto" tamanho="toque" className="max-w-full px-1 text-sm">
                          Ver anúncio
                        </Botao>
                      </details>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Cartao>
        </div>
      )}
    </>
  );
}
