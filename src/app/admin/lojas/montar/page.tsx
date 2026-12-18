import { ArrowLeft } from "lucide-react";
import { classesBotao } from "@/components/ui/botao";
import { voltarParaLojas } from "../voltar";
import { exigirSuperAdmin } from "@/lib/admin/auth";
import { localidadesGestao } from "@/lib/admin/gestao-dados";
import { Aviso, Titulo } from "@/components/admin/ui";
import { FormMontarLoja } from "../montagem-formularios";

// Etapa P5c: só o super admin monta uma loja para depois transferir ao dono.
export const metadata = { title: "Montar loja para um dono" };
export default async function MontarLoja({ searchParams }: { searchParams: Promise<{ voltar?: string | string[] }> }) {
  const { supabase } = await exigirSuperAdmin();
  const locais = await localidadesGestao(supabase);
  const lista = voltarParaLojas((await searchParams).voltar);
  return <div className="max-w-xl [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <a href={lista} className={classesBotao("texto", false, "gap-1 px-1 text-sm", "toque")}>
        <ArrowLeft aria-hidden className="size-4" />Lojas
      </a>
      <Titulo>Montar loja</Titulo>
    </div>
    <p className="mb-2 text-sm text-texto-suave">Prepare a vitrine e envie o convite pelo WhatsApp. A loja só aparece no site quando o titular aceitar.</p>
    {locais ? <FormMontarLoja locais={locais} /> : <Aviso tipo="erro">Não foi possível carregar regiões e cidades.
      <a href={`/admin/lojas/montar?voltar=${encodeURIComponent(lista)}`} className={classesBotao("texto", false, "justify-self-start px-1", "toque")}>Tentar de novo</a>
    </Aviso>}
  </div>;
}
