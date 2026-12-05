"use server";

import { formatarNome } from "@/lib/formatar-nome";
import { linkAnuncio, linkWhatsApp, urlAbsoluta } from "@/lib/formato";
import type { RespostaResumo } from "@/lib/resumo-anuncio";
import { dadosDemo } from "./dados";

// Resumo de EXEMPLO para o retrato do painel do anúncio (/demo/design/inicio-painel). Nada aqui é real e
// nada lê o banco: os anúncios vêm de dados.ts. No lugar de `resumoDoAnuncio`, que é a ação de verdade.
// Alguns anúncios respondem de propósito de outro jeito, para conferir cada estado do painel na tela.

const DESCRICAO =
  "Anúncio de exemplo da bancada de design. Não é uma oferta de verdade.\n" +
  "O texto é comprido de propósito, para mostrar o corte da descrição dentro do painel.\n\n" +
  "Produto conservado, com todos os acessórios.\n" +
  "A retirada seria combinada com o vendedor, em lugar movimentado.\n" +
  "Confira tudo antes de fechar negócio.";

const espera = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));

/** Anúncios com resposta especial: demora, erro, fora do ar e "o anúncio é seu". */
const ESPECIAIS: Record<string, "lento" | "erro" | "fora_do_ar" | "dono"> = {
  "exemplo-2": "lento",
  "exemplo-17": "dono",
  "exemplo-19": "erro",
  "exemplo-20": "fora_do_ar",
};

export async function resumoDeExemplo(id: string): Promise<RespostaResumo> {
  const a = dadosDemo("cheio").anuncios.find((x) => x.id === id);
  const especial = ESPECIAIS[id];
  await espera(especial === "lento" ? 2500 : 400);
  if (!a || especial === "fora_do_ar") return { ok: false, motivo: "fora_do_ar" };
  if (especial === "erro") return { ok: false, motivo: "erro" };

  const caminho = linkAnuncio(a.id, a.titulo, a.slug);
  const titulo = formatarNome(a.titulo) || "Anúncio sem título";
  const loja = a.vitrine_tipo === "loja";
  return {
    ok: true,
    logado: false,
    conversas: false,
    resumo: {
      id: a.id,
      caminho,
      titulo,
      preco_centavos: a.preco_centavos,
      fotos: a.capa ? [a.capa, a.capa] : [],
      cidade: a.cidade,
      bairro: "Centro",
      criado_em: a.criado_em,
      aceita_troca: a.id === "exemplo-4",
      destaque: a.destaque,
      descricao: DESCRICAO,
      e_dono: especial === "dono",
      // Sem número: o link de exemplo não chama ninguém de verdade.
      whatsappHref: especial === "dono" ? null : linkWhatsApp("", titulo, urlAbsoluta(caminho)),
      vendedor: {
        vitrine_id: "exemplo",
        vitrine_slug: "exemplo",
        vitrine_nome: loja ? a.vitrine_nome : "Vendedor Exemplo",
        vitrine_tipo: a.vitrine_tipo,
        vitrine_logo_url: null,
        vitrine_selo: a.vitrine_selo,
        vitrine_desde: "2026-01-10T12:00:00Z",
        vendedor_certificado: false,
      },
      visto: {
        id: a.id, slug: a.slug ?? null, titulo, preco_centavos: a.preco_centavos, cidade: a.cidade, capa: a.capa,
        criado_em: a.criado_em, destaque: a.destaque, vitrine_nome: loja ? a.vitrine_nome : "Vendedor",
        vitrine_selo: a.vitrine_selo, vitrine_tipo: a.vitrine_tipo,
        preco_antes_centavos: a.preco_antes_centavos ?? null, uf: a.uf ?? null,
      },
    },
  };
}
