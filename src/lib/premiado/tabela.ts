import type { AcaoPremiada } from "@/lib/premiado/regras";

// Tabela "O que dá números" da página do Mercado Premiado. Tudo vem do painel: ajuste ausente ou estragado
// derruba a tabela inteira (nulo), para a página nunca mostrar uma quantidade inventada.

const QUANTIDADES = [
  "premiado.numeros_captura", "premiado.numeros_indicou", "premiado.numeros_indicado", "premiado.numeros_anuncio_primeiro",
  "premiado.numeros_anuncio_outros", "premiado.numeros_loja", "premiado.loja_anuncios_minimo", "premiado.numeros_radar",
  "premiado.numeros_vendido", "premiado.vendidos_maximo", "premiado.anuncio_dias_minimo", "premiado.limite_periodo",
] as const;
const DIAS = "premiado.dias_captura";
const EXIGE_ACAO = "premiado.exigir_acao_real";
export const CHAVES_TABELA: string[] = [...QUANTIDADES, DIAS, EXIGE_ACAO];

export type TabelaPremiada = {
  linhas: { acao: AcaoPremiada; texto: string; condicao: string; quantidade: number }[];
  /** Máximo de números por pessoa em cada lista. Zero: sem máximo. */
  limite: number;
  /** Quantos números ganha quem entra pelo link de um amigo. */
  indicado: number;
  /** O amigo também precisa anunciar, pedir no Radar ou favoritar. */
  exigeAcao: boolean;
};

/** O que o amigo precisa fazer quando o painel exige uso de verdade. */
export const ACAO_DO_AMIGO = "anunciar, pedir no Radar ou favoritar um anúncio";

const inteiro = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const NO_DIA = ["no domingo", "na segunda", "na terça", "na quarta", "na quinta", "na sexta", "no sábado"];
const juntar = (itens: string[]) => (itens.length > 1 ? `${itens.slice(0, -1).join(", ")} e ${itens.at(-1)}` : itens.join(""));

/** "na segunda e na sexta". 0 = domingo, que vai para o fim. Nulo: valor estragado. */
function lerDias(v: unknown): string[] | null {
  if (!Array.isArray(v) || !v.every((d) => inteiro(d) && d <= 6)) return null;
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => v.includes(d)).map((d) => NO_DIA[d]);
}

export function montarTabela(ajustes: Map<string, unknown>): TabelaPremiada | null {
  const lidas = QUANTIDADES.map((chave) => ajustes.get(chave));
  const dias = lerDias(ajustes.get(DIAS));
  const exigeAcao = ajustes.get(EXIGE_ACAO);
  if (!lidas.every(inteiro) || !dias || typeof exigeAcao !== "boolean") return null;
  const [captura, indicou, indicado, primeiro, outros, loja, lojaMinimo, radar, vendido, vendidosMaximo, diasMinimo, limite] = lidas;

  const confirmar = `confirmar o WhatsApp${exigeAcao ? ` e ${ACAO_DO_AMIGO}` : ""}.`;
  const porAnuncio = outros === primeiro ? "Por anúncio aprovado."
    : outros === 0 ? "Só no primeiro anúncio desta lista."
      : `No primeiro anúncio desta lista. Nos outros, ${outros.toLocaleString("pt-BR")}.`;
  const semApagar = diasMinimo > 0 ? ` Se apagar antes de ${diasMinimo} ${diasMinimo === 1 ? "dia" : "dias"} sem ter vendido, perde.` : "";

  const linhas: TabelaPremiada["linhas"] = [
    { acao: "captura", texto: "Pegar o número do dia", quantidade: dias.length ? captura : 0, condicao: `1 vez por dia, ${dias.length === 7 ? "todos os dias" : juntar(dias)}.` },
    { acao: "indicou", texto: "Indicar um amigo", quantidade: indicou, condicao: `Por amigo, quando ele ${confirmar}` },
    { acao: "indicado", texto: "Entrar pelo link de um amigo", quantidade: indicado, condicao: `1 vez, em conta nova, quando ${confirmar}` },
    // Com o primeiro em zero, ninguém ganha pelos outros: para o banco, o anúncio seguinte ainda é o primeiro.
    { acao: "anuncio", texto: "Publicar um anúncio", quantidade: primeiro, condicao: porAnuncio + semApagar },
    {
      acao: "loja", texto: "Criar uma loja", quantidade: loja,
      condicao: lojaMinimo === 0 ? "1 vez por loja." : `1 vez, quando ela tiver ${lojaMinimo} ${lojaMinimo === 1 ? "anúncio aprovado" : "anúncios aprovados"}.`,
    },
    { acao: "radar", texto: "Pedir no Radar", quantidade: radar, condicao: "1 vez por lista, quando o pedido for ao ar." },
    {
      acao: "vendido", texto: "Marcar um anúncio como vendido", quantidade: vendidosMaximo > 0 ? vendido : 0,
      condicao: vendidosMaximo === 1 ? "1 anúncio por lista." : `Até ${vendidosMaximo} anúncios por lista.`,
    },
  ];
  return { linhas: linhas.filter((l) => l.quantidade > 0), limite, indicado, exigeAcao };
}
