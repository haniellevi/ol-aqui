import { CheckCheck, ChevronDown } from "lucide-react";
import { exigirTela } from "@/lib/admin/equipe";
import { quando, reais } from "@/lib/admin/formato";
import { LINK_ADMIN_ANUNCIOS, linkAdminAnuncio, linkAdminConversa } from "@/lib/rotas";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { classesBotao } from "@/components/ui/botao";
import { Textarea } from "@/components/ui/textarea";
import { Vazio } from "@/components/ui/vazio";
import { decidirAnuncio, decidirPedido, resolverDenuncia, tirarFotoBanner } from "./actions";
import { BotaoDecisao } from "./botao-decisao";
import { FormTirarBanner } from "./botao-tirar-banner";
import { ItemRevisao, listaRevisao } from "./item-revisao";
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

type Denuncia = { id: string; motivo: string; detalhes: string | null; criado_em: string };

function Motivos({ analise, itens }: { analise: string | null; itens: Denuncia[] }) {
  if (!itens.length) return analise && <span className="text-aviso">{analise}</span>;
  const motivos = new Set(itens.map(d => MOTIVOS[d.motivo] ?? d.motivo));
  return <span className="font-semibold text-perigo">
    {itens.length} {itens.length === 1 ? "denúncia" : "denúncias"} · {Array.from(motivos).join(", ")}
  </span>;
}

function Denuncias({ itens }: { itens: Denuncia[] }) {
  if (!itens.length) return null;
  return <>
    <ul aria-label="Relatos" className="space-y-1 text-sm">
      {itens.map(d => <li key={d.id}>
        <span className="font-semibold text-perigo">{MOTIVOS[d.motivo] ?? d.motivo}</span>
        {d.detalhes && ` · ${d.detalhes}`} <span className="text-legenda text-texto-suave">{quando(d.criado_em)}</span>
      </li>)}
    </ul>
    {itens.length > 1 && <p className="text-sm font-semibold">A decisão vale para todas as denúncias deste item.</p>}
  </>;
}

export default async function ModeracaoPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; ok?: string; falha?: string; aviso?: string }>;
}) {
  const { erro, ok, falha, aviso } = await searchParams;
  // Administrador e moderador. Congelar é só do administrador (o banco também recusa).
  const { supabase, papel } = await exigirTela("moderacao");
  const admin = papel === "administrador";
  const [anunciosR, pedidosR, denunciasR, bannersR, iaR, iaAtivaR] = await Promise.all([
    supabase
      .from("anuncios")
      .select("id, titulo, descricao, preco_centavos, cidade, fotos, motivo_analise, criado_em, atualizado_em, vitrines_lojas(nome)")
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
  const erroFila = anunciosR.error || pedidosR.error || denunciasR.error;
  const vazio = !erroFila && anuncios.length + pedidos.length + denunciasSoltas.length === 0;

  const estadoIA = iaAtivaR.error || typeof iaAtivaR.data !== "boolean" ? "indisponível" : iaAtivaR.data ? "ligada" : "desligada";
  const outras = denuncias.length !== denunciasSoltas.length;
  const pendencias = [
    { id: "anuncios", titulo: "Anúncios", total: anuncios.length },
    { id: "pedidos", titulo: "Pedidos", total: pedidos.length },
    { id: "denuncias", titulo: outras ? "Outras denúncias" : "Denúncias", total: denunciasSoltas.length },
  ].filter(p => p.total > 0);

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <Titulo sub={outras && `${denuncias.length} ${denuncias.length === 1 ? "denúncia aberta" : "denúncias abertas"}`}>Moderação</Titulo>
        {admin && !vazio && <a href={LINK_ADMIN_ANUNCIOS} className={link}>Ver anúncios</a>}
      </div>

      {(falha || aviso) && <Aviso tipo={falha ? "erro" : "ok"}>{falha ?? aviso}</Aviso>}
      {erroFila && <Aviso tipo="erro">Não foi possível carregar toda a fila. <a href="/admin/moderacao" className={link}>Tentar de novo</a></Aviso>}
      {(iaR.error || iaAtivaR.error) && <Aviso tipo="erro">Não foi possível consultar a análise automática. {!erroFila && <a href="/admin/moderacao" className={link}>Tentar de novo</a>}</Aviso>}

      {pendencias.length > 1 && <nav aria-label="Ir para a fila" className="grid grid-cols-1 gap-2 min-[19rem]:auto-cols-fr min-[19rem]:grid-flow-col min-[19rem]:grid-cols-none">
        {pendencias.map(p => <a key={p.id} href={`#${p.id}`} className={`${secundario} text-center tabular-nums`}>
          <span>{p.titulo} ({p.total})</span>
        </a>)}
      </nav>}

      {vazio && <Vazio icone={<CheckCheck />} titulo="Sem denúncias ou itens em análise" className="gap-2 p-3">
        {admin ? <a href={LINK_ADMIN_ANUNCIOS} className={secundario}>Ver anúncios</a> : <a href="/admin/moderacao" className={secundario}>Atualizar fila</a>}
      </Vazio>}

      {anuncios.length > 0 && <h2 id="anuncios" className={titulo}>Anúncios em análise</h2>}
      <ul className={listaRevisao}>
        {anuncios.map((a) => {
          const loja = Array.isArray(a.vitrines_lojas) ? a.vitrines_lojas[0] : a.vitrines_lojas;
          const analise = analisesIA.find(ia => ia.anuncio_id === a.id);
          const relatos = porItem.get(`anuncio:${a.id}`) ?? [];
          return (
            <ItemRevisao key={a.id} tipo="anúncio" titulo={a.titulo} foto={a.fotos?.[0]}
              valor={a.preco_centavos != null ? reais(a.preco_centavos) : "A combinar"}
              resumo={<>
                <span className="text-pretty">{a.cidade}{loja?.nome && ` · ${loja.nome}`} · {quando(a.criado_em)}</span>
                <Motivos analise={a.motivo_analise} itens={relatos} />
              </>}>
              {relatos.length > 0 && a.motivo_analise && <p className="text-sm text-aviso">{a.motivo_analise}</p>}
              {analise && <p className="text-sm text-texto-suave">
                {analise.estado === "manual" ? "Revisão manual" : "Análise automática"} · {analise.motivo ?? "Aguardando conclusão. Você já pode revisar."}
              </p>}
              <Denuncias itens={relatos} />
              {a.descricao && <p className="whitespace-pre-line">{a.descricao}</p>}
              <form action={decidirAnuncio.bind(null, "")} className="space-y-2">
                <input type="hidden" name="id" value={a.id} />
                {admin && <input type="hidden" name="atualizado" value={a.atualizado_em} />}
                <label className="block text-sm">
                  {admin ? "Motivo da recusa ou do congelamento" : "Motivo para recusar"}
                  <Textarea name="motivo" required={admin} minLength={admin ? 3 : undefined} maxLength={admin ? 280 : 300} rows={2} className="mt-1 min-h-toque" />
                  {admin && <span className="text-legenda text-texto-suave">Para recusar, informe de 3 a 280 caracteres.</span>}
                </label>
                <div className={acoes}>
                  <BotaoDecisao action={decidirAnuncio.bind(null, "aprovar")} className={secundario} formNoValidate>Aprovar</BotaoDecisao>
                  <BotaoDecisao action={decidirAnuncio.bind(null, "recusar")} className={perigo}>Recusar</BotaoDecisao>
                </div>
                {admin && <details>
                  <summary className="min-h-toque cursor-pointer py-3 text-sm font-semibold text-beringela">Revisão jurídica</summary>
                  <BotaoDecisao action={decidirAnuncio.bind(null, "congelar")} className={perigo} formNoValidate>Congelar anúncio</BotaoDecisao>
                </details>}
              </form>
            </ItemRevisao>
          );
        })}
      </ul>

      {pedidos.length > 0 && <h2 id="pedidos" className={titulo}>Pedidos do Radar em análise</h2>}
      <ul className={listaRevisao}>
        {pedidos.map((p) => {
          const relatos = porItem.get(`pedido:${p.id}`) ?? [];
          return (
            <ItemRevisao key={p.id} tipo="pedido" titulo={p.titulo} resumo={<>
              <span>{p.cidade} · {quando(p.criado_em)}</span>
              <Motivos analise={p.motivo_analise} itens={relatos} />
            </>}>
              {relatos.length > 0 && p.motivo_analise && <p className="text-sm text-aviso">{p.motivo_analise}</p>}
              <Denuncias itens={relatos} />
              {p.detalhes && <p className="whitespace-pre-line">{p.detalhes}</p>}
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
            </ItemRevisao>
          );
        })}
      </ul>

      {denunciasSoltas.length > 0 && <h2 id="denuncias" className={titulo}>
        {outras ? "Outras denúncias" : "Denúncias"} ({denunciasSoltas.length})
      </h2>}
      <ul className={listaRevisao}>
        {denunciasSoltas.map((d) => (
          <ItemRevisao key={d.id} tipo="denúncia"
            titulo={`${MOTIVOS[d.motivo] ?? d.motivo} · ${ALVOS[d.alvo_tipo] ?? d.alvo_tipo}`}
            resumo={`${d.alvo_id.slice(0, 8)} · ${quando(d.criado_em)}`}>
            <p className="whitespace-pre-line">{d.detalhes || "Sem detalhes adicionais."}</p>
            {d.alvo_tipo === "conversa" && <div className="flex flex-wrap items-center gap-x-2">
              <span className="text-legenda text-texto-suave">A leitura fica registrada.</span>
              <a href={linkAdminConversa(d.alvo_id)} className={link}>Ler conversa</a>
            </div>}
            {d.alvo_tipo === "anuncio" && admin &&
              <a href={linkAdminAnuncio(d.alvo_id)} className={link}>Ver anúncio</a>}
            <form action={resolverDenuncia.bind(null, "")} className={`mt-2 ${acoes}`}>
              <input type="hidden" name="id" value={d.id} />
              <BotaoDecisao action={resolverDenuncia.bind(null, "sim")} className={perigo}>Procede</BotaoDecisao>
              <BotaoDecisao action={resolverDenuncia.bind(null, "nao")} className={secundario}>Não procede</BotaoDecisao>
            </form>
          </ItemRevisao>
        ))}
      </ul>

      <RadarModeracao erro={erro} ok={ok} />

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

      {bannersR.error && <Aviso tipo="erro">Não foi possível carregar os banners das lojas. <a href="/admin/moderacao" className={link}>Tentar de novo</a></Aviso>}
      {banners.length > 0 && <details className="group space-y-2">
        <summary className={resumo}>Banners recentes das lojas ({banners.length}){seta}</summary>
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
