import { exigirTela } from "@/lib/admin/equipe";
import { Cartao, Titulo } from "@/components/admin/ui";
import { LinkArea } from "@/components/admin/link-area";
import { Falha, link } from "../falha";
import { carregarOpcoes } from "../dados";
import { FormLojista } from "../formularios";

export const metadata = { title: "Novo contato · Captação" };

export default async function NovoContatoPage() {
  const { supabase } = await exigirTela("funil");
  const opcoes = await carregarOpcoes(supabase);
  return (
    <div className="max-w-xl space-y-2 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-2 [&>header]:mb-0">
        <LinkArea href="/admin/funil" className={link}>← Captação</LinkArea>
        <Titulo>Novo contato</Titulo>
      </div>
      {opcoes?.regioes.length && opcoes.etapas.some((e) => e.ativa)
        ? <Cartao><FormLojista opcoes={opcoes} /></Cartao>
        : <Falha href="/admin/funil/novo">{opcoes ? "Cadastre uma região e ative uma etapa antes de criar contatos." : "Não foi possível carregar as opções do contato."}</Falha>}
    </div>
  );
}
