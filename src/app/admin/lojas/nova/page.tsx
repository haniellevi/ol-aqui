import { ArrowLeft } from "lucide-react";
import { classesBotao } from "@/components/ui/botao";
import { voltarParaLojas } from "../voltar";
import { exigirAdmin } from "@/lib/admin/auth";
import { localidadesGestao } from "@/lib/admin/gestao-dados";
import { Aviso, Titulo } from "@/components/admin/ui";
import { FormGestaoLoja } from "../gestao-formularios";

export const metadata = { title: "Nova loja" };
export default async function NovaLoja({ searchParams }: { searchParams: Promise<{ voltar?: string | string[] }> }) {
  const { supabase } = await exigirAdmin();
  const locais = await localidadesGestao(supabase);
  const lista = voltarParaLojas((await searchParams).voltar);
  return <div className="max-w-xl [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <a href={lista} className={classesBotao("texto", false, "gap-1 px-1 text-sm", "toque")}>
        <ArrowLeft aria-hidden className="size-4" />Lojas
      </a>
      <Titulo>Nova loja</Titulo>
    </div>
    <p className="mb-2 text-sm text-texto-suave">Escolha uma conta sem loja ou cadastro de vendedor. Depois, confira o plano e a verificação.</p>
    {locais ? <FormGestaoLoja loja={null} locais={locais} /> : <Aviso tipo="erro">Não foi possível carregar regiões e cidades.
      <a href={`/admin/lojas/nova?voltar=${encodeURIComponent(lista)}`} className={classesBotao("texto", false, "justify-self-start px-1", "toque")}>Tentar de novo</a>
    </Aviso>}
  </div>;
}
