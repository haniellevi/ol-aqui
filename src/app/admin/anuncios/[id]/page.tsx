import { ChevronDown, ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Aviso, Cartao, Titulo, estiloCampo } from "@/components/admin/ui";
import { ROTULO_ANUNCIO } from "@/components/conta/situacao-anuncios";
import { ConversaAtendimento } from "@/components/atendimento/conversa";
import { exigirTela } from "@/lib/admin/equipe";
import { ehUuid, linkAnuncio, preco } from "@/lib/formato";
import { LINK_ADMIN_ATENDIMENTOS, linkAdminAnuncio } from "@/lib/rotas";
import type { MeuAnuncio } from "@/lib/tipos";
import { abrirAtendimento, administrarAnuncio, delegarAtendimento, editarComoEquipe } from "./actions";
import { origemAnuncio, voltarAnuncios } from "../origem";
import { Badge } from "@/components/ui/badge";
import { eSuperAdmin } from "@/lib/admin/auth";
import { lerHistorico } from "@/lib/dados/historico";
import { ListaHistorico } from "@/components/conta/lista-historico";
import { FormApagarDeVez, FormLixeiraAnuncio } from "../../lixeira/formularios";

export const metadata = { title: "Gerenciar anúncio" };

const resumo = "flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />;

type AnuncioAdmin = Pick<MeuAnuncio, "id" | "slug" | "titulo" | "cidade" | "status" | "descricao" | "fotos" | "motivo_analise" | "preco_centavos" | "atualizado_em"> & {
  excluido_com_loja: boolean;
  vitrines_lojas: { nome: string; dono_id: string } | null;
};

export default async function GerenciarAnuncioPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ antes?: string; erro?: string; ok?: string; voltar?: string }>;
}) {
  const { supabase, userId } = await exigirTela("anuncios");
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const { antes, erro, ok, voltar } = await searchParams;
  const lista = voltarAnuncios(voltar);
  const caminho = linkAdminAnuncio(id) + origemAnuncio(lista);
  const origem = <input type="hidden" name="voltar" value={lista} />;
  const retorno = <a href={lista} className={classesBotao("texto", false, "max-w-full px-1 text-sm", "toque")}>
    <ChevronLeft aria-hidden />{lista.startsWith(LINK_ADMIN_ATENDIMENTOS) ? "Voltar aos atendimentos" : "Voltar aos anúncios"}
  </a>;
  const { data: a, error } = await supabase.from("anuncios")
    .select("id, slug, titulo, cidade, status, descricao, fotos, motivo_analise, preco_centavos, atualizado_em, excluido_com_loja, vitrines_lojas(nome, dono_id)")
    .eq("id", id).maybeSingle<AnuncioAdmin>();
  if (error) return <Aviso tipo="erro">
    Não foi possível carregar o anúncio.
    <div className="flex flex-wrap gap-2">
      <a href={caminho} className={classesBotao("secundario", false, "", "toque")}>Tentar de novo</a>
      {retorno}
    </div>
  </Aviso>;
  if (!a) notFound();
  const vendedor = a.vitrines_lojas;
  const outro = !!vendedor && vendedor.dono_id !== userId;
  const [conversaR, contatoR, superAdmin, historico] = await Promise.all([
    outro ? supabase.from("atendimentos_anuncio").select("id, aki_ativo, aki_versao, aguarda_equipe").eq("anuncio_id", id).eq("anunciante_id", vendedor.dono_id).maybeSingle() : null,
    outro ? supabase.rpc("admin_whatsapp_anunciante", { p_anuncio: id }) : null,
    eSuperAdmin(supabase),
    lerHistorico({ anuncio: id }, 20).catch(() => null),
  ]);
  const conversa = conversaR?.data;
  const whatsapp = typeof contatoR?.data === "string" ? contatoR.data.replace(/\D/g, "") : "";
  const titulo = a.titulo?.trim() || "Anúncio sem título";
  const situacao = ROTULO_ANUNCIO[a.status];
  const emAnalise = a.status === "em_analise";
  const podeRevisar = a.status === "ativo" || a.status === "pausado";
  const podeEditar = a.status !== "excluido" && a.status !== "congelado" && a.status !== "rascunho";
  const descricao = a.descricao && <p className="text-base whitespace-pre-wrap">{a.descricao}</p>;
  const fotos = a.fotos.filter(src => /^https:\/\//i.test(src));

  const decisao = emAnalise ? "Recusar anúncio" : a.status === "ativo" ? "Retirar do ar para revisão" : "Enviar para nova revisão";

  return <div className="grid min-w-0 gap-2 [overflow-wrap:anywhere] lg:grid-cols-2 lg:items-start">
    <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
      {retorno}
      {(a.status === "ativo" || a.status === "vendido") && <Botao href={linkAnuncio(id, a.titulo, a.slug)} variante="texto" tamanho="toque" className="px-1 text-sm">Ver no site</Botao>}
    </div>
    {(erro || ok) && <div className="col-span-full"><Aviso tipo={erro ? "erro" : "ok"}>{erro || ok}</Aviso></div>}
    <Cartao className="lg:row-span-2 @max-3xs/area:px-1">
      <div className="grid gap-x-2 @3xs/painel:grid-cols-[minmax(0,1fr)_auto]">
        <Titulo sub={[vendedor?.nome, a.cidade].filter(Boolean).join(" · ")}>{titulo}</Titulo>
        <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-2 @3xs/painel:max-w-40 @3xs/painel:flex-col @3xs/painel:items-end">
          <p className="text-lg font-bold text-beringela tabular-nums">{preco(a.preco_centavos)}</p>
          <Badge variant={situacao.cor}>{situacao.texto}</Badge>
        </div>
      </div>
      {a.motivo_analise && <p className="mb-2 text-sm font-semibold text-aviso">{a.motivo_analise}</p>}
      {!emAnalise && a.descricao && a.descricao.length > 240 ? (
        <details className="group">
          <summary className={resumo}>Descrição do anúncio{seta}</summary>
          {descricao}
        </details>
      ) : descricao}
      {fotos.length > 0 && <ul aria-label="Fotos do anúncio" className="mt-2 grid grid-cols-2 gap-2 @3xs/painel:grid-cols-4">
        {fotos.map((src, i) => <li key={`${i}-${src}`}>
          <a href={src} target="_blank" rel="noopener noreferrer" className="block min-h-toque rounded-campo focus-visible:outline-2 focus-visible:outline-laranja-escuro">
            {/* Abrir o original permite à equipe conferir a foto sem cortes. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`Ampliar foto ${i + 1} de ${fotos.length} de ${titulo}`} className="aspect-4/3 w-full rounded-campo bg-fundo object-cover" loading="lazy" referrerPolicy="no-referrer" />
          </a>
        </li>)}
      </ul>}
    </Cartao>

    {(emAnalise || podeRevisar) && <Cartao aria-labelledby="acao-anuncio" className="space-y-2 py-2">
      <h2 id="acao-anuncio" className="sr-only">Gerenciar situação</h2>
      {emAnalise && <form action={administrarAnuncio.bind(null, id, a.status, a.atualizado_em, "aprovar")}>
        {origem}
        <Botao type="submit" variante={conversa ? "secundario" : "primario"} tamanho="acao" larguraTotal>Aprovar e colocar no ar</Botao>
      </form>}
      <details className="group">
        <summary className={resumo}>{decisao}{seta}</summary>
        <form action={administrarAnuncio.bind(null, id, a.status, a.atualizado_em, emAnalise ? "recusar" : "revisar")} className="mt-2 space-y-2">
          {origem}
          <label htmlFor="motivo-administracao" className="block text-rotulo font-semibold">Motivo da decisão</label>
          <textarea id="motivo-administracao" name="motivo" rows={2} required minLength={3} maxLength={280}
            className={`${estiloCampo} h-auto min-h-20 py-2`} aria-describedby="ajuda-motivo-administracao" />
          <p id="ajuda-motivo-administracao" className="text-sm text-texto-suave">O anunciante pode ler o motivo em Meus anúncios.</p>
          <Botao type="submit" variante="secundario">{decisao}</Botao>
        </form>
      </details>
    </Cartao>}

    {outro && <Cartao aria-labelledby="contato-anunciante" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="contato-anunciante" className="text-lg text-beringela">Contato com o anunciante</h2>
        {conversa && <a href="#conversa" className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Ver conversa</a>}
      </div>
      <div className="flex flex-wrap gap-2">
        {/^[1-9]\d{9,14}$/.test(whatsapp) && <Botao href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" variante="whatsapp" tamanho="acao" className="max-w-full flex-auto px-3 sm:flex-none">WhatsApp</Botao>}
        {conversaR?.error ? <Aviso tipo="erro">Não foi possível carregar a conversa. Atualize a página.</Aviso> : conversa ?
          <form className="min-w-0 flex-auto sm:flex-none" action={delegarAtendimento.bind(null, id, conversa.id, !conversa.aki_ativo, conversa.aki_versao)}>
            {origem}
            <Botao type="submit" variante="secundario" tamanho="acao" className="w-full px-3">{conversa.aki_ativo ? "Retomar atendimento" : "Delegar à Lia"}</Botao>
          </form> : <form className="min-w-0 flex-auto sm:flex-none" action={abrirAtendimento.bind(null, id)}>
            {origem}
            <Botao type="submit" variante="secundario" tamanho="acao" className="w-full px-3">Abrir conversa privada</Botao>
          </form>}
      </div>
      {contatoR?.error && <p className="text-sm text-perigo">Não foi possível consultar o WhatsApp do anunciante.</p>}
      {conversa && <p className="text-sm text-texto-suave">
        {conversa.aki_ativo ? "A Lia pode responder às dúvidas de suporte enviadas a ela." : "A equipe cuida desta conversa."}
        {conversa.aguarda_equipe && " Há mensagem aguardando atendimento."}
      </p>}
    </Cartao>}
    {superAdmin && !a.excluido_com_loja && <details className="group/restritas min-w-0 space-y-2 [&_details:not([open])]:py-0 [&_label:has([type=checkbox])]:min-h-toque [&_summary]:min-h-toque [&_summary]:content-center">
      <summary className={resumo}><h2 className="text-lg">Ações restritas</h2><ChevronDown aria-hidden className="size-4 shrink-0 group-open/restritas:rotate-180" /></summary>
      {/* P5b-2a: editar o anúncio de outra pessoa abre 2 horas de edição, avisa o dono e vai para o histórico. */}
      {outro && podeEditar && <details className="group">
        <summary className={resumo}>Editar anúncio{seta}</summary>
        <form action={editarComoEquipe.bind(null, id)} className="mt-2 space-y-2">
          {origem}
          <label htmlFor="motivo-edicao" className="block text-rotulo font-semibold">Motivo da edição</label>
          <textarea id="motivo-edicao" name="motivo" rows={2} required minLength={3} maxLength={300}
            className={`${estiloCampo} h-auto min-h-20 py-2`} aria-describedby="ajuda-motivo-edicao" />
          <p id="ajuda-motivo-edicao" className="text-sm text-texto-suave">O dono recebe um aviso com o motivo. A edição vale por 2 horas e cada mudança vai para o histórico.</p>
          <Botao type="submit" variante="secundario">Editar anúncio</Botao>
        </form>
      </details>}
      {a.status === "excluido"
        ? <FormApagarDeVez tipo="anuncio" id={id} nome={titulo} />
        : <FormLixeiraAnuncio id={id} />}
    </details>}

    {historico && <details className="group min-w-0">
      <summary className={resumo}><h2 className="text-lg">Histórico</h2>{seta}</summary>
      <ListaHistorico linhas={historico} vazio="As mudanças aparecem aqui depois que o anúncio for publicado." />
    </details>}
    {conversa && <div className="col-span-full min-w-0"><ConversaAtendimento id={conversa.id} caminho={caminho} antes={antes} equipe aki={conversa.aki_ativo} /></div>}
  </div>;
}
