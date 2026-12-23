// Textos e formatos do Radar (servem no servidor e no navegador).
import { preco } from "@/lib/formato";
import type { MotivoFechamento, SituacaoPedido } from "@/lib/tipos-radar";
import type { MinhaConta } from "@/lib/tipos";
import { LINK_LOJA_VERIFICAR } from "@/lib/rotas";
import { LINK_VERIFICACAO_VENDEDOR } from "@/lib/verificacao-vendedor";
import type { TomSelo } from "@/components/ui/badge";

const FUSO = "America/Fortaleza";

/** Link "voltar" do topo das telas do Radar: 48px, 18px e anel de foco (como o LINK_TOPO do anunciar). */
export const LINK_VOLTAR =
  "-ml-2 inline-flex min-h-12 w-fit items-center gap-1 rounded-card px-2 text-facil font-semibold text-laranja-escuro " +
  "hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro";
/** Link dentro do texto: anel de foco no teclado. */
export const FOCO_LINK = "rounded-card focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro";
const diaHora = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** "sex., 14/11 às 15:00" */
export function dataHoraCurta(iso: string | Date): string {
  const partes = diaHora.formatToParts(typeof iso === "string" ? new Date(iso) : iso);
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? "";
  return `${v("weekday")} ${v("day")}/${v("month")} às ${v("hour")}:${v("minute")}`;
}

/** 24 → "24 horas"; 72 → "3 dias"; 168 → "7 dias"; 36 → "36 horas". */
export function rotuloPrazo(horas: number): string {
  if (horas % 24 === 0) {
    const d = horas / 24;
    return d === 1 ? "24 horas" : `${d} dias`;
  }
  return horas === 1 ? "1 hora" : `${horas} horas`;
}

/** O símbolo da moeda acompanha o valor na quebra de linha. */
export function precoRadar(centavos: number): string {
  return preco(centavos).replace(" ", "\u00a0");
}

/** "R$ 1.000 a R$ 2.000", "até R$ 2.000", "a partir de R$ 1.000", "Valor a combinar". */
export function faixaPreco(min: number | null, max: number | null): string {
  if (min != null && max != null) return `${precoRadar(min)} a ${precoRadar(max)}`;
  if (max != null) return `até ${precoRadar(max)}`;
  if (min != null) return `a partir de ${precoRadar(min)}`;
  return "Valor a combinar";
}

/** Etiqueta da situação do pedido para quem pediu. */
export function rotuloSituacao(s: SituacaoPedido, motivo: MotivoFechamento): { texto: string; tom: "ok" | "aviso" | "neutro" } {
  if (s === "em_analise") return { texto: "Em análise", tom: "aviso" };
  if (s === "prazo_acabou") return { texto: "Prazo acabou · escolha", tom: "aviso" };
  if (s === "aberto") return { texto: "No ar", tom: "ok" };
  switch (motivo) {
    case "resolvido":
      return { texto: "Resolvido", tom: "neutro" };
    case "cancelado":
      return { texto: "Cancelado", tom: "neutro" };
    case "moderacao":
      return { texto: "Tirado pela equipe", tom: "aviso" };
    default:
      return { texto: "Encerrado", tom: "neutro" };
  }
}

export const CLASSE_TOM: Record<"ok" | "aviso" | "neutro", TomSelo> = {
  ok: "success",
  aviso: "warning",
  neutro: "secondary",
};

/** "6 propostas, a menor R$ 1.850" / "1 proposta de R$ 900" / "Nenhuma proposta ainda". */
export function resumoPropostas(total: number, menor: number | null): string {
  if (total <= 0) return "Nenhuma proposta ainda";
  if (total === 1) return menor != null ? `1 proposta de ${precoRadar(menor)}` : "1 proposta";
  return menor != null ? `${total} propostas, a menor ${precoRadar(menor)}` : `${total} propostas`;
}

/** Valor editável em reais, preservando os centavos. */
export const textoPrecoProposta = (centavos: number | null) => centavos === null ? "" : (centavos / 100).toFixed(2).replace(".", ",");

/**
 * Loja (ou PF) ativa com plano que tem Radar, mas sem acesso: o que falta é a verificação,
 * não um plano. Devolve a página de verificação; null quando o caminho é mesmo "Ver planos".
 */
export function linkVerificarParaRadar(conta: Pick<MinhaConta, "vitrine" | "plano"> | null | undefined, temAcesso: boolean): string | null {
  const v = conta?.vitrine;
  const p = conta?.plano;
  if (temAcesso || !v || v.status !== "ativa" || !p) return null;
  if (!p.acesso_radar || p.e_teste || (p.preco_centavos <= 0 && p.codigo !== "promocional")) return null;
  return v.tipo === "pf" ? LINK_VERIFICACAO_VENDEDOR : LINK_LOJA_VERIFICAR;
}
