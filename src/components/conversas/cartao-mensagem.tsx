import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ehSlugAnuncio, preco } from "@/lib/formato";
import { linkConversa } from "@/lib/rotas";
import { dataHoraCurta } from "@/components/radar/util";
import type { MensagemConversa, PapelConversa } from "@/lib/tipos-conversas";

export const ALERTA_GOLPE = "Nunca pague adiantado sem ver o produto.";
export const AVISO_ACOMPANHA = "O Mercado da Região acompanha esta conversa para sua segurança e para saber se você já resolveu.";

const LINK = "inline-flex min-h-toque min-w-toque items-center rounded-campo font-semibold text-laranja-escuro underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-laranja-escuro";

function Hora({ iso }: { iso: string }) {
  return <time dateTime={iso} className="text-legenda text-texto-suave tabular-nums">{dataHoraCurta(iso)}</time>;
}

// Uma mensagem da conversa: balão de texto, cartão de anúncio ou de proposta, ou aviso do sistema.
// `meuLado` decide o alinhamento (minhas à direita). O link do pedido só aparece para o cliente.
export function CartaoMensagem({ m, meuLado, autorNome, conversaId }: { m: MensagemConversa; meuLado: PapelConversa | null; autorNome?: string | null; conversaId?: string }) {
  if (m.tipo === "sistema" || m.lado === "sistema") {
    return <li className="flex flex-col items-center gap-0.5 py-1 text-center text-sm [overflow-wrap:anywhere] text-texto-suave">
      <span>{m.texto}</span><Hora iso={m.criado_em} />
    </li>;
  }
  const meu = meuLado !== null && m.lado === meuLado;
  const quem = autorNome ?? (meu ? "Você" : m.lado === "loja" ? "Loja" : "Cliente");
  const alinhamento = meu ? "items-end" : "items-start";

  if (m.tipo === "anuncio" || m.tipo === "proposta") {
    const proposta = m.tipo === "proposta";
    const anuncio = typeof m.anuncio_link === "string" && m.anuncio_link.startsWith("/anuncio/") &&
      ehSlugAnuncio(m.anuncio_link.slice("/anuncio/".length)) ? m.anuncio_link : null;
    const volta = conversaId && meuLado ? `?${new URLSearchParams({ voltar: linkConversa(conversaId) })}` : "";
    return <li className={`flex flex-col gap-0.5 [overflow-wrap:anywhere] ${alinhamento}`}>
      <span className="sr-only">{quem}:</span>
      <Card size="sm" className="@container w-full max-w-md gap-1 px-3 text-base @max-3xs/conta:px-1">
        <p className="text-sm font-semibold text-beringela">
          {proposta ? (meu ? "Sua proposta" : "Proposta da loja") : "Anúncio"}
          {proposta && m.pedido_titulo && ` para ${m.pedido_titulo}`}
        </p>
        {(m.anuncio_id || !proposta) && <div className="flex flex-col items-start gap-2 @3xs:flex-row @3xs:items-center">
          {m.anuncio_foto
            // eslint-disable-next-line @next/next/no-img-element -- foto do Storage com tamanho fixo e pequeno
            ? <img src={m.anuncio_foto} alt="" width={64} height={64} className="size-16 shrink-0 rounded-campo object-cover" />
            : null}
          <div className="flex min-w-0 flex-col">
            <span className="text-base">{m.anuncio_titulo ?? "Anúncio fora do ar"}</span>
            {m.anuncio_titulo && <span className="text-lg font-bold text-beringela tabular-nums">{preco(m.anuncio_preco_centavos)}</span>}
          </div>
        </div>}
        {proposta && m.proposta_retirada && <p className="text-sm text-texto-suave">Esta proposta não está mais disponível.</p>}
        {proposta && !m.proposta_retirada && m.proposta_preco_centavos != null && <p>Preço da proposta: <strong className="inline-block max-w-full text-lg font-bold text-beringela tabular-nums">{preco(m.proposta_preco_centavos)}</strong></p>}
        {proposta && !m.proposta_retirada && m.texto && <p className="whitespace-pre-line">{m.texto}</p>}
        <div className="flex flex-wrap gap-x-4 gap-y-2 empty:hidden">
          {anuncio && <Link href={anuncio + volta} className={LINK}>Ver anúncio</Link>}
          {proposta && m.pedido_id && meuLado === "cliente" && <Link href={`/radar/pedido/${m.pedido_id}`} className={LINK}>Ver meu pedido</Link>}
        </div>
      </Card>
      <Hora iso={m.criado_em} />
    </li>;
  }

  return <li className={`flex flex-col gap-0.5 [overflow-wrap:anywhere] ${alinhamento}`}>
    <div className={`max-w-[85%] rounded-card px-3 py-2 text-base @max-3xs/conta:max-w-full @max-3xs/conta:px-2 ${meu ? "bg-selecao" : "border border-borda bg-cartao"}`}>
      <span className="sr-only">{quem}: </span>
      {autorNome && <span className="mb-1 block text-sm font-semibold text-texto-suave">{autorNome}</span>}
      <p className="break-words whitespace-pre-line">{m.texto}</p>
    </div>
    {m.alerta_golpe && <p className="flex max-w-[85%] items-center gap-2 text-sm font-semibold text-aviso">
      <AlertTriangle className="size-4 shrink-0" aria-hidden /> {ALERTA_GOLPE}
    </p>}
    <Hora iso={m.criado_em} />
  </li>;
}
