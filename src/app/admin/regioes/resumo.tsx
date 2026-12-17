import { inteiro } from "@/lib/admin/formato";
import type { RegiaoAdmin } from "@/lib/tipos-cadastros";

export function ResumoRegiao({ regiao: r }: { regiao: RegiaoAdmin }) {
  return (
    <span className="block text-legenda text-texto-suave tabular-nums">
      <span className="block">
        {r.cidade_sede ? `Sede em ${r.cidade_sede}` : "Sem sede"} · {inteiro(r.cidades_ativas)} de {inteiro(r.cidades_total)}{" "}
        {r.cidades_total === 1 ? "cidade ativa" : "cidades ativas"}
      </span>
      <span className="flex flex-wrap gap-x-3">
        <span>
          {inteiro(r.anuncios_ativos)} {r.anuncios_ativos === 1 ? "anúncio no ar" : "anúncios no ar"} · {inteiro(r.pessoas)} {r.pessoas === 1 ? "conta" : "contas"}
        </span>
        <span>
          {inteiro(r.lojas)} {r.lojas === 1 ? "loja" : "lojas"} · {inteiro(r.vendedores_pf)} {r.vendedores_pf === 1 ? "pessoa vendendo" : "pessoas vendendo"}
        </span>
      </span>
    </span>
  );
}
