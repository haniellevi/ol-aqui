import { CheckCheck, ChevronDown } from "lucide-react";
import { exigirTela } from "@/lib/admin/equipe";
import { quando, reais } from "@/lib/admin/formato";
import { LINK_ADMIN_ANUNCIOS, linkAdminConversa } from "@/lib/rotas";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { classesBotao } from "@/components/ui/botao";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Vazio } from "@/components/ui/vazio";
import { decidirAnuncio, decidirPedido, resolverDenuncia, tirarFotoBanner } from "./actions";
import { BotaoDecisao } from "./botao-decisao";
import { FormTirarBanner } from "./botao-tirar-banner";
import { RadarModeracao } from "./radar-moderacao";

export const metadata = { title: "Moderação" };

const MOTIVOS: Record<string, string> = {
  golpe: "Golpe",
  proibido: "Item proibido",
  falso: "Anúncio falso",
  ofensivo: "Ofensivo",
  duplicado: "Duplicado",
  outro: "Outro",
};

const ALVOS: Record<string, string> = { anuncio: "Anúncio", pedido: "Pedido", conversa: "Conversa", vitrine: "Vitrine" };
const titulo = "pt-1 text-lg text-beringela";
const grade = "grid items-start gap-2 empty:hidden lg:grid-cols-2";
const resumo = "flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />;
const acoes = "grid gap-2 min-[19rem]:grid-cols-2";
const link = classesBotao("texto", false, "max-w-full px-1 text-sm", "toque");
const secundario = classesBotao("secundario", false, "max-w-full px-2 text-sm", "toque");
const perigo = classesBotao("perigo", false, "max-w-full px-2 text-sm", "toque");

function Denuncias({ itens }: { itens: { id: string; motivo: string; detalhes: string | null; criado_em: string }[] }) {
  if (!itens.length) return null;
  return <ul className="mt-1 space-y-1 text-sm">
    {itens.map(d => <li key={d.id}>
      <strong className="text-perigo">Denúncia · {MOTIVOS[d.motivo] ?? d.motivo}</strong>
      {d.detalhes && ` · ${d.detalhes}`} <span className="text-legenda text-texto-suave">{quando(d.criado_em)}</span>
    </li>)}
  </ul>;
}

export default async function ModeracaoPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string; falha?: string; aviso?: string }>;
}) {
  const { erro, ok, falha, aviso } = await searchParams;
  // Administrador e moderador. Congelar é só do administrador (o banco também recusa).
  const { supabase, papel } = await exigirTela("moderacao");
  const podeCongelar = papel === "administrador";
  const [anunciosR, pedidosR, denunciasR, bannersR, iaR, iaAtivaR] = await Promise.all([
    supabase
      .from("anuncios")
      .select("id, titulo, descricao, preco_centavos, cidade, fotos, motivo_analise, criado_em, vitrines_lojas(nome)")
      .eq("status", "em_analise")
      .order("criado_em"),
    supabase.from("radar_pedidos").select("id, titulo, detalhes, cidade, motivo_analise, criado_em").eq("status", "em_analise").order("criado_em"),
    supabase.from("denuncias").select("id, alvo_tipo, alvo_id, motivo, detalhes, criado_em").eq("status", "aberta").order("criado_em"),
    supabase.rpc("banners_para_moderacao"),
    supabase.from("moderacao_ia").select("anuncio_id, estado, motivo, concluido_em, criado_em").order("criado_em", { ascending: false }).limit(100),
    supabase.rpc("moderacao_ia_ligada"),
  ]);
  const banners = (bannersR.data ?? []) as { id: string; nome: string; slug: string; cidade: string; banner_url: string; atualizado_em: string }[];
  const anuncios = anunciosR.data ?? [];
  const pedidos = pedidosR.data ?? [];
  const denuncias = denunciasR.data ?? [];
  // Associe cada denúncia uma só vez. Itens de tabelas diferentes podem ter o mesmo ID.
  const porItem = new Map<string, typeof denuncias>();
  for (const a of anuncios) porItem.set(`anuncio:${a.id}`, []);
  for (const p of pedidos) porItem.set(`pedido:${p.id}`, []);
  const denunciasSoltas: typeof denuncias = [];
  for (const d of denuncias) (porItem.get(`${d.alvo_tipo}:${d.alvo_id}`) ?? denunciasSoltas).push(d);
  const analisesIA = iaR.data ?? [];
  const erroFila = anunciosR.error || pedidosR.error || denunciasR.error || bannersR.error;
  const vazio = !erroFila && anuncios.length + pedidos.length + denunciasSoltas.length === 0;

  const estadoIA = iaAtivaR.error || typeof iaAtivaR.data !== "boolean" ? "indisponível" : iaAtivaR.data ? "ligada" : "desligada";
  const pendencias = [
    { id: "anuncios", titulo: "Anúncios", total: anuncios.length },
    { id: "pedidos", titulo: "Pedidos", total: pedidos.length },
    { id: "denuncias", titulo: denuncias.length === denunciasSoltas.length ? "Denúncias" : "Outras denúncias", total: denunciasSoltas.length },
  ].filter(p => p.total > 0);

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <Titulo>Moderação</Titulo>
        {papel === "administrador" && !vazio && <a href={LINK_ADMIN_ANUNCIOS} className={link}>Ver anúncios</a>}
      </div>

      {(falha || aviso) && <Aviso tipo={falha ? "erro" : "ok"}>{falha ?? aviso}</Aviso>}
      {erroFila && <Aviso tipo="erro">Não foi possível carregar toda a fila. <a href="/admin/moderacao" className={link}>Tentar de novo</a></Aviso>}
      {(iaR.error || iaAtivaR.error) && <Aviso tipo="erro">Não foi possível consultar a análise automática. {!erroFila && <a href="/admin/moderacao" className={link}>Tentar de novo</a>}</Aviso>}

      <details className="group text-sm text-texto-suave">
        <summary className={resumo}>Análise automática {estadoIA}{seta}</summary>
        <p>Termos sexuais ou violentos exigem revisão da equipe. Aprovar libera o item se ainda estiver no prazo. Recusar tira o item do ar.</p>
        <p className="mt-1">A IA pode concluir análises da regra anterior. Ela divide o orçamento com a Lia.</p>
        {analisesIA.length > 0 && <>
          <h2 className="mt-2 font-semibold text-beringela">Últimas análises</h2>
          <p>O histórico inclui itens já revisados e novas análises após edições.</p>
          <ul className="mt-2 divide-y divide-borda">
            {analisesIA.slice(0, 20).map((a, i) => <li className="py-2" key={`${a.anuncio_id}-${i}`}>
              <strong>{a.estado === "aprovado" ? "Aprovado pela IA" : a.estado === "manual" ? "Encaminhado para revisão manual" : a.estado === "obsoleto" ? "Anúncio alterado" : "Aguardando análise"}</strong>
              {" · "}{quando(a.concluido_em ?? a.criado_em)}{a.motivo && ` · ${a.motivo}`}
            </li>)}
          </ul>
        </>}
      </details>

      {pendencias.length > 1 && <nav aria-label="Ir para a fila" className="grid grid-cols-1 gap-2 min-[19rem]:auto-cols-fr min-[19rem]:grid-flow-col min-[19rem]:grid-cols-none">
        {pendencias.map(p => <a key={p.id} href={`#${p.id}`} className={`${secundario} text-center tabular-nums`}>
          <span>{p.titulo} ({p.total})</span>
        </a>)}
      </nav>}

      {vazio && <Vazio icone={<CheckCheck />} titulo="Nada esperando revisão" texto="Confira a fila novamente mais tarde.">
        {papel === "administrador" ? <a href={LINK_ADMIN_ANUNCIOS} className={secundario}>Ver anúncios</a> : <a href="/admin/moderacao" className={secundario}>Atualizar fila</a>}
      </Vazio>}

      {anuncios.length > 0 && <h2 id="anuncios" className={titulo}>Anúncios em análise</h2>}
      <div className={grade}>
        {anuncios.map((a) => {
          const loja = Array.isArray(a.vitrines_lojas) ? a.vitrines_lojas[0] : a.vitrines_lojas;
          const analise = analisesIA.find(ia => ia.anuncio_id === a.id);
          return (
            <Cartao key={a.id} aria-labelledby={`anuncio-${a.id}`}>
              <div className="flex gap-2 max-[19rem]:flex-col">
                {a.fotos?.[0] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.fotos[0]} alt={`Foto de ${a.titulo}`} loading="lazy" className="aspect-4/3 w-20 shrink-0 self-start rounded-campo object-cover" />
                )}
                <div className="min-w-0">
                  <h3 id={`anuncio-${a.id}`} className="text-beringela">{a.titulo}</h3>
                  <p className="text-lg font-bold text-beringela tabular-nums">{a.preco_centavos != null ? reais(a.preco_centavos) : "A combinar"}</p>
                  <p className="text-legenda text-texto-suave">{a.cidade}{loja?.nome && ` · ${loja.nome}`} · {quando(a.criado_em)}</p>
                </div>
              </div>
              {a.motivo_analise && <Badge variant="warning" className="mt-1">{a.motivo_analise}</Badge>}
              {analise && <p className="mt-1 text-sm text-texto-suave">
                {analise.estado === "manual" ? "Revisão manual" : "Análise automática"} · {analise.motivo ?? "Aguardando conclusão. Você já pode revisar."}
              </p>}
              <Denuncias itens={porItem.get(`anuncio:${a.id}`) ?? []} />
              <details className="group mt-1">
                <summary className={resumo}>Revisar anúncio<span className="sr-only">{a.titulo}</span>{seta}</summary>
                {a.descricao && <p className="mb-2 whitespace-pre-line">{a.descricao}</p>}
                <form action={decidirAnuncio.bind(null, "")} className="space-y-2">
                  <input type="hidden" name="id" value={a.id} />
                  <label className="block text-sm">
                    {podeCongelar ? "Motivo para recusar ou congelar" : "Motivo para recusar"}
                    <Textarea name="motivo" maxLength={300} rows={2} className="mt-1 min-h-toque" />
                  </label>
                  <div className={acoes}>
                    <BotaoDecisao action={decidirAnuncio.bind(null, "aprovar")} className={secundario}>Aprovar</BotaoDecisao>
                    <BotaoDecisao action={decidirAnuncio.bind(null, "recusar")} className={perigo}>Recusar</BotaoDecisao>
                  </div>
                  {podeCongelar && <details>
                    <summary className="min-h-toque cursor-pointer py-3 text-sm font-semibold text-beringela">Revisão jurídica</summary>
                    <BotaoDecisao action={decidirAnuncio.bind(null, "congelar")} className={perigo}>Congelar anúncio</BotaoDecisao>
                  </details>}
                </form>
              </details>
            </Cartao>
          );
        })}
      </div>

      {pedidos.length > 0 && <h2 id="pedidos" className={titulo}>Pedidos do Radar em análise</h2>}
      <div className={grade}>
        {pedidos.map((p) => (
          <Cartao key={p.id} aria-labelledby={`pedido-${p.id}`}>
            <h3 id={`pedido-${p.id}`} className="text-beringela">{p.titulo}</h3>
            <p className="text-legenda text-texto-suave">{p.cidade} · {quando(p.criado_em)}</p>
            {p.motivo_analise && <Badge variant="warning" className="mt-1">{p.motivo_analise}</Badge>}
            <Denuncias itens={porItem.get(`pedido:${p.id}`) ?? []} />
            <details className="group mt-1">
              <summary className={resumo}>Revisar pedido<span className="sr-only">{p.titulo}</span>{seta}</summary>
              {p.detalhes && <p className="mb-2 whitespace-pre-line">{p.detalhes}</p>}
              <form action={decidirPedido.bind(null, "")} className="space-y-2">
                <input type="hidden" name="id" value={p.id} />
                <label className="block text-sm">Motivo para recusar
                  <Textarea name="motivo" maxLength={300} rows={2} className="mt-1 min-h-toque" />
                </label>
                <div className={acoes}>
                  <BotaoDecisao action={decidirPedido.bind(null, "aprovar")} className={secundario}>Aprovar</BotaoDecisao>
                  <BotaoDecisao action={decidirPedido.bind(null, "recusar")} className={perigo}>Recusar</BotaoDecisao>
                </div>
              </form>
            </details>
          </Cartao>
        ))}
      </div>

      {denunciasSoltas.length > 0 && <h2 id="denuncias" className={titulo}>Denúncias de outros itens</h2>}
      <div className={grade}>
        {denunciasSoltas.map((d) => (
          <Cartao key={d.id}>
            <h3 className="text-beringela">{MOTIVOS[d.motivo] ?? d.motivo}</h3>
            <p className="text-legenda text-texto-suave">{ALVOS[d.alvo_tipo] ?? d.alvo_tipo} · {d.alvo_id.slice(0, 8)} · {quando(d.criado_em)}</p>
            {d.detalhes && <p className="mt-1">{d.detalhes}</p>}
            {d.alvo_tipo === "conversa" && <a href={linkAdminConversa(d.alvo_id)} className={link}>Ler conversa</a>}
            <form action={resolverDenuncia.bind(null, "")} className={`mt-2 ${acoes}`}>
              <input type="hidden" name="id" value={d.id} />
              <BotaoDecisao action={resolverDenuncia.bind(null, "sim")} className={perigo}>Procede</BotaoDecisao>
              <BotaoDecisao action={resolverDenuncia.bind(null, "nao")} className={secundario}>Não procede</BotaoDecisao>
            </form>
          </Cartao>
        ))}
      </div>

      <RadarModeracao erro={erro} ok={ok} />

      {banners.length > 0 && <details className="group">
        <summary className={resumo}>Banners das lojas ({banners.length}){seta}</summary>
        <div className={grade}>
          {banners.map((b) => (
            <Cartao key={b.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={b.banner_url} alt={`Banner de ${b.nome}`} loading="lazy" className="aspect-[3/1] w-full rounded-campo object-cover" />
              <a href={`/loja/${b.slug}`} target="_blank" rel="noopener noreferrer" className={link}>
                {b.nome}<span className="sr-only"> (nova aba)</span>
              </a>
              <p className="text-legenda text-texto-suave">{b.cidade} · {quando(b.atualizado_em)}</p>
              <FormTirarBanner id={b.id} loja={b.nome} action={tirarFotoBanner} />
            </Cartao>
          ))}
        </div>
      </details>}
    </div>
  );
}
