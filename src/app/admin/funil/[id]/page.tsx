import { notFound } from "next/navigation";
import { exigirTela } from "@/lib/admin/equipe";
import { quando } from "@/lib/admin/formato";
import { ehUuid } from "@/lib/formato";
import type { LojistaFunil, NotaFunil } from "@/lib/admin/funil";
import { Cartao, Titulo } from "@/components/admin/ui";
import { LinkArea } from "@/components/admin/link-area";
import { Resumo } from "@/components/ui/summary";
import { Falha, link } from "../falha";
import { carregarOpcoes } from "../dados";
import { BotaoApagarLojista, BotaoApagarNota, FormLojista, NovaNota } from "../formularios";

export const metadata = { title: "Contato · Captação" };
export const dynamic = "force-dynamic";

export default async function ContatoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const { supabase } = await exigirTela("funil");
  const [lojistaR, notasR, opcoes] = await Promise.all([
    supabase.from("funil_lojistas").select("*, vitrines_lojas(slug, nome, plano, status)").eq("id", id).maybeSingle(),
    supabase.from("funil_notas").select("id, texto, automatica, autor_id, criado_em, perfis(nome)").eq("lojista_id", id).order("criado_em", { ascending: false }).limit(100),
    carregarOpcoes(supabase),
  ]);
  const voltar = <LinkArea href="/admin/funil" className={link}>← Captação</LinkArea>;
  const href = `/admin/funil/${id}`;
  if (lojistaR.error) return <>{voltar}<Titulo>Contato</Titulo><Falha href={href}>Não foi possível abrir o contato.</Falha></>;
  if (!lojistaR.data) notFound();
  const lojista = lojistaR.data as LojistaFunil & { vitrines_lojas: { slug: string; nome: string; plano: string; status: string } | null };
  const notas = ((notasR.data ?? []) as unknown as (NotaFunil & { perfis: { nome: string } | { nome: string }[] | null })[]).map((n) => ({
    ...n,
    perfis: Array.isArray(n.perfis) ? n.perfis[0] ?? null : n.perfis,
  }));
  const loja = Array.isArray(lojista.vitrines_lojas) ? lojista.vitrines_lojas[0] : lojista.vitrines_lojas;

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-2 [&>header]:mb-0">
        {voltar}
        <Titulo>{lojista.nome_loja}</Titulo>
      </div>
      {loja ? (
        <a className={link} href={`/loja/${loja.slug}`} target="_blank" rel="noopener noreferrer">
          Ver {loja.nome} · Plano {loja.plano}{loja.status !== "ativa" ? ` · ${loja.status}` : ""}
        </a>
      ) : <p className="text-sm text-texto-suave">A loja será vinculada quando se cadastrar com este WhatsApp.</p>}
      <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-[3fr_2fr]">
        <Cartao>
          {opcoes && opcoes.regioes.some((r) => r.valor === lojista.microrregiao_id) && opcoes.etapas.some((e) => e.codigo === lojista.etapa)
            ? <FormLojista key={lojista.id} lojista={lojista} opcoes={opcoes} />
            : <Falha href={href}>Não foi possível carregar as opções do contato.</Falha>}
        </Cartao>
        <Cartao className="space-y-2 px-2 py-1">
          <div className="grid items-center gap-2 min-[19rem]:grid-cols-[auto_1fr]">
            <h2 className="text-base font-semibold text-beringela md:text-lg">Anotações</h2>
            <details className="min-w-0 open:col-span-full">
              <Resumo className="px-2">Nova anotação</Resumo>
              <NovaNota id={lojista.id} />
            </details>
          </div>
          {notasR.error ? <Falha href={href}>Não foi possível carregar as anotações.</Falha> : (
            <ol className="space-y-2 pb-2">
              {notas.map((n) => (
                <li key={n.id} className={`border-l-2 pl-3 ${n.automatica ? "border-borda" : "border-laranja"}`}>
                  <p className={`whitespace-pre-wrap text-sm [overflow-wrap:anywhere] ${n.automatica ? "text-texto-suave" : "text-beringela"}`}>{n.texto}</p>
                  <div className="flex flex-wrap items-center gap-2 text-legenda text-texto-suave">
                    <span>{quando(n.criado_em)}{n.perfis?.nome ? ` · ${n.perfis.nome}` : ""}</span>
                    {!n.automatica && <BotaoApagarNota id={lojista.id} nota={n.id} />}
                  </div>
                </li>
              ))}
              {notas.length === 0 && <li className="text-sm text-texto-suave">Nenhuma anotação ainda.</li>}
            </ol>
          )}
        </Cartao>
      </div>
      <details>
        <Resumo className="px-2">Remover contato</Resumo>
        <div className="mt-2"><BotaoApagarLojista id={lojista.id} nome={lojista.nome_loja} /></div>
      </details>
    </div>
  );
}
