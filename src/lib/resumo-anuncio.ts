// Resumo de um anúncio para o painel do Início (computador): só o que o painel mostra,
// mais o card que "Vistos há pouco" guarda. O número do WhatsApp nunca sai solto: vai só o link pronto.
import { formatarNome } from "@/lib/formatar-nome";
import { linkAnuncio, linkWhatsApp, urlAbsoluta } from "@/lib/formato";
import { ehTelefoneGuardado } from "@/lib/telefone";
import { primeiroNome } from "@/components/vitrine/util";
import type { AnuncioPublico } from "@/lib/tipos";
import type { AnuncioVisto } from "@/lib/vistos";

export type ResumoAnuncio = {
  id: string;
  /** Endereço da página inteira do anúncio. */
  caminho: string;
  titulo: string;
  preco_centavos: number | null;
  fotos: string[];
  cidade: string | null;
  bairro: string | null;
  criado_em: string;
  aceita_troca: boolean;
  destaque: boolean;
  descricao: string;
  e_dono: boolean;
  /** Link pronto do WhatsApp; null para o dono e para telefone inválido. */
  whatsappHref: string | null;
  vendedor: Pick<
    AnuncioPublico,
    "vitrine_id" | "vitrine_slug" | "vitrine_nome" | "vitrine_tipo" | "vitrine_logo_url" | "vitrine_selo" | "vitrine_desde" | "vendedor_certificado"
  >;
  visto: AnuncioVisto;
};

/** O que a busca do resumo responde ao painel. */
export type RespostaResumo =
  | { ok: true; resumo: ResumoAnuncio; logado: boolean; conversas: boolean }
  | { ok: false; motivo: "fora_do_ar" | "erro" };

/** Só anúncio ativo vira resumo; qualquer outro caso (ou anúncio que não existe) devolve null. */
export function montarResumo(
  a: AnuncioPublico | null,
  extra?: { preco_antes_centavos?: number | null; uf?: string | null },
): ResumoAnuncio | null {
  if (!a || a.status !== "ativo") return null;
  const caminho = linkAnuncio(a.id, a.titulo, a.slug);
  const titulo = formatarNome(a.titulo) || "Anúncio sem título";
  // Mesma regra da página do anúncio: telefone válido e quem vê não é o dono.
  const whatsappHref = ehTelefoneGuardado(a.whatsapp) && a.whatsapp && !a.e_dono ? linkWhatsApp(a.whatsapp, titulo, urlAbsoluta(caminho)) : null;
  return {
    id: a.id,
    caminho,
    titulo,
    preco_centavos: a.preco_centavos,
    fotos: a.fotos,
    cidade: a.cidade,
    bairro: a.bairro,
    criado_em: a.criado_em,
    aceita_troca: a.aceita_troca,
    destaque: a.destaque,
    descricao: (a.descricao ?? "").trim(),
    e_dono: a.e_dono,
    whatsappHref,
    vendedor: {
      vitrine_id: a.vitrine_id,
      vitrine_slug: a.vitrine_slug,
      vitrine_nome: a.vitrine_nome,
      vitrine_tipo: a.vitrine_tipo,
      vitrine_logo_url: a.vitrine_logo_url,
      vitrine_selo: a.vitrine_selo,
      vitrine_desde: a.vitrine_desde,
      vendedor_certificado: a.vendedor_certificado,
    },
    visto: {
      id: a.id,
      slug: a.slug ?? null,
      titulo,
      preco_centavos: a.preco_centavos,
      cidade: a.cidade ?? "",
      capa: a.fotos[0] ?? null,
      criado_em: a.criado_em,
      destaque: a.destaque,
      vitrine_nome: a.vitrine_tipo === "pf" ? primeiroNome(a.vitrine_nome) : formatarNome(a.vitrine_nome),
      vitrine_selo: a.vitrine_selo,
      vitrine_tipo: a.vitrine_tipo,
      preco_antes_centavos: extra?.preco_antes_centavos ?? null,
      uf: extra?.uf ?? null,
    },
  };
}
