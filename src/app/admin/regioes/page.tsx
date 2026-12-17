import Link from "next/link";
import { ChevronDown, ChevronRight, MapPin } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { lerRegioes } from "@/lib/admin/cadastros";
import { inteiro } from "@/lib/admin/formato";
import { linkAdminRegiao, LINK_ADMIN_REGIOES } from "@/lib/rotas";
import { Cartao, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { FormNovaRegiao } from "./formularios";
import { ResumoRegiao } from "./resumo";

export const metadata = { title: "Regiões e cidades" };

export default async function RegioesPage() {
  const { supabase } = await exigirAdmin();
  const { regioes, falhou } = await lerRegioes(supabase);

  if (falhou) {
    return (
      <Vazio titulo="Não conseguimos abrir as regiões" texto="Confira a internet e tente de novo." className="p-3">
        <Botao href={LINK_ADMIN_REGIOES} variante="secundario" larguraTotal>
          Tentar de novo
        </Botao>
      </Vazio>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 gap-x-2 min-[19rem]:grid-cols-[minmax(0,1fr)_auto]">
        <Titulo sub={regioes.length ? `${inteiro(regioes.length)} ${regioes.length === 1 ? "região" : "regiões"}` : undefined}>
          Regiões e cidades
        </Titulo>
        <details open={!regioes.length} className="group contents [&::details-content]:col-span-full">
          <summary className={classesBotao("secundario", false, "mb-2 cursor-pointer list-none self-start px-3 [&::-webkit-details-marker]:hidden", "toque")}>
            Nova região
            <ChevronDown className="size-4 group-open:rotate-180" aria-hidden />
          </summary>
          <Cartao className="col-span-full mb-2">
            <p className="mb-2 text-sm text-texto-suave">Após criar a região, adicione cidades de qualquer estado. As mudanças ficam no histórico.</p>
            <FormNovaRegiao />
          </Cartao>
        </details>
      </div>

      {!regioes.length ? (
        <Vazio titulo="Nenhuma região ainda" texto="Preencha o formulário acima para criar a primeira." icone={<MapPin />} className="p-3" />
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {regioes.map((r) => (
            <li key={r.id}>
              <Link href={linkAdminRegiao(r.id)} prefetch={false} className="block h-full rounded-card active:brightness-95">
                <Cartao className="flex h-full min-h-toque items-center gap-2 [overflow-wrap:anywhere] md:hover:bg-fundo">
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 text-base font-semibold text-beringela">
                      {r.nome}
                      {!r.ativa && <Badge variant="secondary">Inativa</Badge>}
                    </span>
                    <ResumoRegiao regiao={r} />
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
                </Cartao>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
