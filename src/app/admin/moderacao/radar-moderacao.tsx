import { exigirTela } from "@/lib/admin/equipe";
import { quando, reais } from "@/lib/admin/formato";
import { Aviso } from "@/components/admin/ui";
import { classesBotao } from "@/components/ui/botao";
import { BotaoDecisao } from "./botao-decisao";
import { ChevronDown } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { ItemRevisao, listaRevisao } from "./item-revisao";
import { moderarRadar } from "./actions";

// Radar na moderação: pedidos e propostas mais recentes, com ocultar / devolver / remover e o motivo.
// A regra e o histórico ficam no banco (moderar_radar + logs_atividade).
const NA_TELA = 25;
const resumo = "flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0 group-open/fila:rotate-180" />;

type LinhaPedido = {
  id: string;
  titulo: string;
  detalhes: string | null;
  cidade: string;
  status: string;
  fechado_motivo: string | null;
  moderado_motivo: string | null;
  total_propostas: number;
  criado_em: string;
};

type LinhaProposta = {
  id: string;
  preco_centavos: number | null;
  mensagem: string | null;
  foto_url: string | null;
  status: "ativa" | "oculta" | "retirada";
  moderado_motivo: string | null;
  criado_em: string;
  vitrines_lojas: { nome: string } | { nome: string }[] | null;
  radar_pedidos: { titulo: string } | { titulo: string }[] | null;
};

const um = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export async function RadarModeracao({ erro, ok }: { erro?: string; ok?: string }) {
  const { supabase } = await exigirTela("moderacao");
  const [pedidosR, propostasR] = await Promise.all([
    supabase
      .from("radar_pedidos")
      .select("id, titulo, detalhes, cidade, status, fechado_motivo, moderado_motivo, total_propostas, criado_em")
      .neq("status", "em_analise")
      .order("criado_em", { ascending: false })
      .limit(NA_TELA),
    supabase
      .from("radar_propostas")
      // A relação inversa indica a proposta escolhida, não o pedido que recebeu esta proposta.
      .select("id, preco_centavos, mensagem, foto_url, status, moderado_motivo, criado_em, vitrines_lojas(nome), radar_pedidos!radar_propostas_pedido_id_fkey(titulo)")
      .order("criado_em", { ascending: false })
      .limit(NA_TELA),
  ]);
  const pedidos = (pedidosR.data ?? []) as LinhaPedido[];
  const propostas = (propostasR.data ?? []) as unknown as LinhaProposta[];

  return (
    <section id="radar" className="space-y-2 pt-1 [overflow-wrap:anywhere]">
      <h2 className="text-lg text-beringela">Atividade do Radar</h2>
      {(erro || ok) && <Aviso tipo={erro ? "erro" : "ok"}>{erro ?? ok}</Aviso>}
      {(pedidosR.error || propostasR.error) && <Aviso tipo="erro">
        Não foi possível carregar {pedidosR.error && propostasR.error ? "os pedidos e as propostas" : pedidosR.error ? "os pedidos" : "as propostas"}.
        <a href="/admin/moderacao#radar" className={classesBotao("texto", false, "justify-self-start px-1", "toque")}>Tentar de novo</a>
      </Aviso>}
      {!pedidosR.error && !propostasR.error && !pedidos.length && !propostas.length && <p className="text-sm text-texto-suave">Sem pedidos ou propostas recentes.</p>}
      {pedidos.length > 0 && <details className="group/fila space-y-2">
        <summary className={resumo}>Pedidos recentes ({pedidos.length}){seta}</summary>
        <ul className={listaRevisao}>
          {pedidos.map((p) => {
            const tirado = p.fechado_motivo === "moderacao";
            return (
              <ItemRevisao key={p.id} tipo="pedido" titulo={p.titulo} resumo={<>
                <span>{p.cidade} · <time dateTime={p.criado_em} className="inline-block [overflow-wrap:normal]">{quando(p.criado_em)}</time></span>
                <span>{p.total_propostas} {p.total_propostas === 1 ? "proposta" : "propostas"} · {tirado ? "retirado pela equipe" : p.status}</span>
                {p.moderado_motivo && <span className="text-aviso">Motivo · {p.moderado_motivo}</span>}
              </>}>
                {p.detalhes && <p className="whitespace-pre-line">{p.detalhes}</p>}
                <FormModerar tipo="pedido" id={p.id} oculto={tirado} />
              </ItemRevisao>
            );
          })}
        </ul>
      </details>}
      {propostas.length > 0 && <details className="group/fila space-y-2">
        <summary className={resumo}>Propostas recentes ({propostas.length}){seta}</summary>
        <ul className={listaRevisao}>
          {propostas.map((r) => (
            <ItemRevisao key={r.id} tipo="proposta" titulo={um(r.vitrines_lojas)?.nome ?? "Loja indisponível"}
              foto={r.foto_url} valor={r.preco_centavos != null ? reais(r.preco_centavos) : "Sem preço"}
              resumo={<>
                <span className="text-sm text-texto">{um(r.radar_pedidos)?.titulo ?? "Pedido indisponível"}</span>
                <span>{quando(r.criado_em)} · {r.status === "retirada" ? "retirada pela loja" : r.status === "oculta" ? "oculta" : "no ar"}</span>
                {r.moderado_motivo && <span className="text-aviso">Motivo · {r.moderado_motivo}</span>}
              </>}>
              {r.mensagem && <p className="whitespace-pre-line">{r.mensagem}</p>}
              <FormModerar tipo="proposta" id={r.id} oculto={r.status === "oculta"} retirada={r.status === "retirada"} />
            </ItemRevisao>
          ))}
        </ul>
      </details>}
    </section>
  );
}

function FormModerar({ tipo, id, oculto, retirada }: { tipo: "pedido" | "proposta"; id: string; oculto: boolean; retirada?: boolean }) {
  return (
    <form action={moderarRadar.bind(null, "")} className="space-y-2">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm">
        Motivo para {oculto || retirada ? "remover" : "ocultar ou remover"}
        <span className="block text-legenda text-texto-suave">Use pelo menos 3 caracteres. O dono vê e o motivo fica no histórico.</span>
        <Textarea name="motivo" maxLength={300} rows={2} className="mt-1 min-h-toque" />
      </label>
      {!retirada && (oculto ? (
        <BotaoAcao acao="devolver" variante="secundario" texto="Devolver ao ar" />
      ) : (
        <BotaoAcao acao="ocultar" variante="secundario" texto="Ocultar" />
      ))}
      <details>
        <summary className="min-h-toque cursor-pointer py-3 text-sm font-semibold text-perigo">Remover de vez</summary>
        <label className="my-2 flex min-h-toque cursor-pointer items-center gap-2 text-sm text-texto">
          <input type="checkbox" name="confirmar_remover" value="sim" className="size-5 shrink-0 accent-laranja-escuro" />
          Sim, remover de vez{tipo === "pedido" ? " (apaga também as propostas)" : ""}. Não dá para desfazer.
        </label>
        <BotaoAcao acao="remover" variante="perigo" texto="Remover" />
      </details>
    </form>
  );
}

// A ação de cada botão é explícita; motivo e confirmação continuam no mesmo formulário.
function BotaoAcao({ acao, variante, texto }: { acao: string; variante: "secundario" | "perigo"; texto: string }) {
  return (
    <BotaoDecisao action={moderarRadar.bind(null, acao)} className={classesBotao(variante, false, "max-w-full px-2 text-sm", "toque")}>
      {texto}
    </BotaoDecisao>
  );
}
