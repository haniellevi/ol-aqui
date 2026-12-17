import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Building2, ChevronDown } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { lerRegiao } from "@/lib/admin/cadastros";
import { textoUso } from "@/lib/admin/regras-cadastros";
import { ehUuid } from "@/lib/formato";
import { LINK_ADMIN_REGIOES, linkAdminRegiao } from "@/lib/rotas";
import { Cartao, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { AcoesCidade, BotaoApagarRegiao, FormAdicionarCidade, FormRegiao } from "../formularios";
import { ResumoRegiao } from "../resumo";

export const metadata = { title: "Região" };

const abrirFormulario = classesBotao("secundario", true, "cursor-pointer list-none px-2 [&::-webkit-details-marker]:hidden", "toque");

export default async function RegiaoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const { supabase } = await exigirAdmin();
  const { regiao, cidades, falhou } = await lerRegiao(supabase, id);

  // Uma falha só na consulta de cidades também impede editar a sede ou apagar a região.
  if (falhou) {
    return (
      <Vazio titulo="Não conseguimos abrir a região e as cidades" texto="Confira a internet e tente de novo." className="p-3">
        <Botao href={linkAdminRegiao(id)} variante="secundario" larguraTotal>
          Tentar de novo
        </Botao>
        <Botao href={LINK_ADMIN_REGIOES} variante="texto" larguraTotal>
          Todas as regiões
        </Botao>
      </Vazio>
    );
  }
  if (!regiao) notFound();

  // UF mais comum da região: vem marcada ao adicionar cidade.
  const contagemUf = new Map<string, number>();
  for (const c of cidades) contagemUf.set(c.uf, (contagemUf.get(c.uf) ?? 0) + 1);
  const ufPadrao = [...contagemUf.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "PI";
  const vazia = regiao.pessoas === 0 && regiao.lojas === 0 && regiao.vendedores_pf === 0 && regiao.anuncios_total === 0;

  return (
    <div className="[overflow-wrap:anywhere]">
      <Link href={LINK_ADMIN_REGIOES} className="inline-flex min-h-toque items-center gap-2 text-sm font-semibold text-laranja-escuro">
        <ArrowLeft className="size-4 shrink-0" aria-hidden />
        Todas as regiões
      </Link>
      <Titulo sub={<ResumoRegiao regiao={regiao} />}>{regiao.nome}</Titulo>

      <div className="mb-2 flex flex-wrap gap-2">
        <details className="group min-w-0 grow basis-auto open:basis-full md:grow-0">
          <summary className={abrirFormulario}>
            Editar região
            <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
          </summary>
          <Cartao className="mt-2">
            <FormRegiao regiao={regiao} cidades={cidades} />
          </Cartao>
        </details>
        <details open={!cidades.length} className="group min-w-0 grow basis-auto open:basis-full md:grow-0">
          <summary className={abrirFormulario}>
            Nova cidade
            <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
          </summary>
          <Cartao className="mt-2">
            <FormAdicionarCidade regiaoId={regiao.id} ufPadrao={ufPadrao} />
          </Cartao>
        </details>
      </div>

      {cidades.length ? (
        <Cartao>
          <h2 className="text-lg font-semibold text-beringela">Cidades</h2>
          <p className="mt-1 text-sm text-texto-suave">
            Ao desativar, a cidade sai do cadastro, da busca e do Radar. Lojas e anúncios continuam.
          </p>
          <ul className="mt-2 divide-y divide-borda">
            {cidades.map((c) => {
              const uso = textoUso(c);
              return (
                <li
                  key={c.id}
                  className={`grid grid-cols-1 items-center gap-2 py-2 last:pb-0 ${uso && !c.e_sede ? "min-[19rem]:grid-cols-[minmax(0,1fr)_auto]" : "sm:grid-cols-[minmax(0,1fr)_auto]"}`}
                >
                  <div className="min-w-0">
                    <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base font-semibold text-beringela">
                      {c.nome}-{c.uf}
                      {c.e_sede && <Badge>Sede</Badge>}
                      {!c.ativa && <Badge variant="secondary">Desativada</Badge>}
                    </h3>
                    <p className="text-legenda text-texto-suave">{uso || "Sem uso"}</p>
                  </div>
                  <AcoesCidade cidade={c} regiaoId={regiao.id} uso={uso} />
                </li>
              );
            })}
          </ul>
        </Cartao>
      ) : (
        <Vazio titulo="Nenhuma cidade nesta região" texto="Adicione a primeira em Nova cidade." icone={<Building2 />} className="p-3" />
      )}

      {vazia ? (
        <Cartao className="mt-2">
          <p className="mb-2 text-sm text-texto-suave">Apagar a região também apaga todas as cidades dela.</p>
          <BotaoApagarRegiao regiao={regiao} />
        </Cartao>
      ) : (
        <p className="mt-2 text-legenda text-texto-suave">
          Não é possível apagar a região com contas, lojas ou anúncios. Cidades em uso só podem ser desativadas.
        </p>
      )}
    </div>
  );
}
