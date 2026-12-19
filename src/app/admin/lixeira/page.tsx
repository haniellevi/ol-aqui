import { RefreshCw, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { LinkArea } from "@/components/admin/link-area";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { classesBotao } from "@/components/ui/botao";
import { Resumo } from "@/components/ui/summary";
import { Vazio } from "@/components/ui/vazio";
import { eSuperAdmin, exigirAdmin } from "@/lib/admin/auth";
import { quando } from "@/lib/admin/formato";
import type { Lixeira } from "@/lib/admin/lixeira";
import { FormApagarDeVez, FormRestaurar } from "./formularios";

export const metadata = { title: "Lixeira" };

const ORIGEM: Record<string, string> = { usuario: "Pedido do titular", dono: "Pedido do dono", admin: "Equipe", conta: "Junto com a conta" };
const prazo = "Contas, lojas e anúncios ficam aqui por 30 dias. Pagamentos e provas congeladas ficam guardados.";

function Grupo({ titulo, quantidade, children }: { titulo: string; quantidade: number; children: ReactNode }) {
  if (!quantidade) return null;
  return <Cartao aria-label={titulo} className="px-3 py-2">
    <h2 className="mb-1 flex items-center justify-between gap-2 text-sm font-semibold text-beringela">
      {titulo} <span className="text-legenda text-texto-suave tabular-nums">{quantidade}</span>
    </h2>
    <ul className="divide-y divide-borda border-t border-borda">{children}</ul>
  </Cartao>;
}

type ItemProps = {
  tipo: "conta" | "loja" | "anuncio"; id: string; nome: string; origem: string; data: string;
  apagarApos: string; motivo?: string | null; comConta?: boolean; superAdmin: boolean;
};

function Item({ tipo, id, nome, origem, data, apagarApos, motivo, comConta, superAdmin }: ItemProps) {
  const dias = Math.ceil((Date.parse(apagarApos) - Date.now()) / 86_400_000);
  const restante = dias <= 0 ? "Próxima limpeza" : dias === 1 ? "Falta 1 dia" : `Faltam ${dias} dias`;
  const destino = { conta: "usuarios", loja: "lojas", anuncio: "anuncios" }[tipo];
  return <li className="py-1 [overflow-wrap:anywhere]">
    <details>
      <Resumo className="font-normal">
        <span className="block text-sm font-semibold text-beringela">{nome}</span>
        <span className="block text-legenda text-texto-suave">
          <span className={dias <= 1 ? "font-semibold text-perigo" : "font-semibold"}>{restante}</span> · {origem}
        </span>
      </Resumo>
      <div className="space-y-2 py-2 text-sm">
        <p className="text-legenda text-texto-suave">Na lixeira desde {quando(data)}. Prazo até {quando(apagarApos)}.</p>
        {motivo && <p>{motivo}</p>}
        <LinkArea href={`/admin/${destino}/${id}`} className={classesBotao("texto", false, "", "toque")}>
          {tipo === "anuncio" ? "Abrir anúncio" : "Abrir ficha"}
        </LinkArea>
        {comConta ? <p>A loja volta ou é apagada junto com a conta do titular.</p> : <>
          {tipo === "anuncio"
            ? <p>O anunciante pode restaurar em Meus anúncios.</p>
            : <FormRestaurar tipo={tipo} id={id} />}
          {superAdmin && <FormApagarDeVez tipo={tipo} id={id} nome={nome} />}
        </>}
      </div>
    </details>
  </li>;
}

export default async function PaginaLixeira() {
  const { supabase } = await exigirAdmin();
  const [{ data, error }, superAdmin] = await Promise.all([supabase.rpc("admin_lixeira"), eSuperAdmin(supabase)]);
  const l = data as Lixeira | null;
  if (error || !l || !Array.isArray(l.contas) || !Array.isArray(l.lojas) || !Array.isArray(l.anuncios)) return <>
    <Titulo>Lixeira</Titulo>
    <Aviso tipo="erro">Não foi possível abrir a lixeira.</Aviso>
    <LinkArea href="/admin/lixeira" className={classesBotao("secundario", false, "mt-2", "toque")}>Tentar de novo</LinkArea>
  </>;

  const grupos = [l.contas, l.lojas, l.anuncios].filter(lista => lista.length).length;
  if (!grupos) return <>
    <Titulo>Lixeira</Titulo>
    <Vazio titulo="Lixeira vazia" texto={prazo} icone={<Trash2 />} className="gap-2 p-3">
      <LinkArea href="/admin/lixeira" className={classesBotao("texto", false, "", "toque")}><RefreshCw aria-hidden />Atualizar</LinkArea>
    </Vazio>
  </>;

  return <>
    <Titulo sub={prazo}>Lixeira</Titulo>
    {!superAdmin && <p className="mb-2 text-legenda text-texto-suave">Só o super admin pode antecipar a exclusão.</p>}
    <div className={`grid items-start gap-2 ${grupos === 3 ? "xl:grid-cols-3" : ""} ${grupos > 1 ? "lg:grid-cols-2" : ""}`}>
      <Grupo titulo="Contas" quantidade={l.contas.length}>
        {l.contas.map(c => <Item key={c.id} tipo="conta" id={c.id} nome={c.nome} origem={ORIGEM[c.origem] ?? c.origem}
          data={c.pedida_em} apagarApos={c.apagar_apos} motivo={c.motivo} superAdmin={superAdmin} />)}
      </Grupo>
      <Grupo titulo="Lojas" quantidade={l.lojas.length}>
        {l.lojas.map(v => <Item key={v.id} tipo="loja" id={v.id} nome={v.nome}
          origem={`${ORIGEM[v.origem] ?? v.origem} · ${v.anuncios} ${v.anuncios === 1 ? "anúncio" : "anúncios"}`}
          data={v.excluida_em} apagarApos={v.apagar_apos} motivo={v.motivo} comConta={v.origem === "conta"} superAdmin={superAdmin} />)}
      </Grupo>
      <Grupo titulo="Anúncios" quantidade={l.anuncios.length}>
        {l.anuncios.map(a => <Item key={a.id} tipo="anuncio" id={a.id} nome={a.titulo?.trim() || "Anúncio sem título"}
          origem={a.loja} data={a.excluido_em} apagarApos={a.apagar_apos} superAdmin={superAdmin} />)}
      </Grupo>
    </div>
  </>;
}
