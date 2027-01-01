// Mercado Premiado: regras que o site e o navegador usam. Quem decide é o banco (migrações 20270102*);
// aqui ficam só os formatos, os nomes e a conta do ganhador para mostrar na tela.

/** Código do link de indicação: 7 letras ou números, sem I, O, 0 e 1. Igual ao do banco (premiado_codigos). */
export const CODIGO_INDICACAO = /^[A-HJ-NP-Z2-9]{7}$/;

export type AcaoPremiada = "captura" | "indicou" | "indicado" | "anuncio" | "loja" | "radar" | "vendido";

/** O que a pessoa fez para ganhar o número. */
export const NOME_ACAO: Record<AcaoPremiada, string> = {
  captura: "Pegou o número do dia",
  indicou: "Indicou um amigo",
  indicado: "Entrou pelo link de um amigo",
  anuncio: "Publicou um anúncio",
  loja: "Criou uma loja",
  radar: "Fez um pedido no Radar",
  vendido: "Marcou um anúncio como vendido",
};

/**
 * O número mais próximo do resultado, para cima ou para baixo. Empate: o maior.
 * 99999 e 00000 não são vizinhos. Sem números → null.
 */
export function maisProximo(numeros: string[], resultado: string): string | null {
  const alvo = Number(resultado);
  let melhor: string | null = null;
  for (const n of numeros) {
    const diferenca = melhor === null ? -1 : Math.abs(Number(n) - alvo) - Math.abs(Number(melhor) - alvo);
    if (diferenca < 0 || (diferenca === 0 && Number(n) > Number(melhor))) melhor = n;
  }
  return melhor;
}

// ---------------------------------------------------------------------------
// Painel (/admin/premiado)
// ---------------------------------------------------------------------------

/**
 * A página pública /mercado-premiado já existe? Enquanto for `false`, o programa não liga, na tela e no servidor:
 * os links de convite levariam a um endereço que não existe. A Parte 2 muda para `true` junto com a página.
 */
export const PAGINA_PUBLICA_PRONTA: boolean = false;
export const AVISO_PAGINA_PUBLICA =
  "A página do Mercado Premiado ainda não está pronta no site. Até lá, ele não pode ser ligado: os links de convite não abririam.";

/** Cada período tem os números de 00000 a 99999. Perto do fim, o painel avisa. */
export const NUMEROS_DO_PERIODO = 100_000;
export const NUMEROS_PERTO_DO_FIM = 90_000;

/** "1 número", "1.540 números". */
export const quantosNumeros = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "número" : "números"}`;

/** Pergunta do botão de ligar e desligar uma região. */
export function perguntaDoBotao(regiao: string, ligar: boolean): { titulo: string; texto: string; acao: string; perigo?: boolean } {
  return ligar
    ? { titulo: `Ligar o Mercado Premiado em ${regiao}?`, texto: "Os números começam a valer agora e aparecem no site.", acao: "Ligar" }
    : { titulo: `Desligar o Mercado Premiado em ${regiao}?`, texto: "Os números já entregues continuam guardados. Ninguém ganha número novo e o site para de mostrar o programa.", acao: "Desligar", perigo: true };
}

/** Por que a indicação foi para análise (premiado_indicacoes.suspeitas). */
export const NOME_SUSPEITA: Record<string, string> = {
  mesmo_aparelho: "Os dois usaram o mesmo aparelho",
  mesma_internet: "Os dois usaram a mesma internet",
  muitas_no_dia: "Quem indicou trouxe muitos amigos no mesmo dia",
};

/** Motivos que o banco escreve em premiado_indicacoes.motivo. Texto fora desta lista foi escrito no painel. */
export const MOTIVO_INDICACAO: Record<string, string> = {
  falha_no_credito: "Não deu certo na hora; aprovar dá os números.",
  numeros_acabaram: "Os números do período tinham acabado. Aprove quando abrir o próximo período.",
  whatsapp_repetido: "O WhatsApp do amigo já tinha sido usado em outra conta.",
  programa_desligado: "O Mercado Premiado estava desligado quando o amigo confirmou o WhatsApp.",
  amigo_nao_participa: "O amigo não pode participar: é da equipe, está bloqueado ou a conta está na lixeira.",
  recusada_no_painel: "Recusada no painel, sem motivo escrito.",
};

/** Situações de uma indicação, na ordem do filtro. A primeira é a que abre. */
export const SITUACAO_INDICACAO: { id: string; nome: string }[] = [
  { id: "para_decidir", nome: "Esperando decisão" },
  { id: "em_analise", nome: "Em análise" },
  { id: "aguardando_whatsapp", nome: "Falta o amigo confirmar o WhatsApp" },
  { id: "aguardando_acao", nome: "Falta o amigo usar o site" },
  { id: "valendo", nome: "Valendo" },
  { id: "recusada", nome: "Recusadas" },
  { id: "todas", nome: "Todas" },
];
export const ESTADO_INDICACAO: Record<string, string> = {
  em_analise: "Em análise",
  aguardando_whatsapp: "Falta o WhatsApp",
  aguardando_acao: "Falta usar o site",
  valendo: "Valendo",
  recusada: "Recusada",
};

/** O que a pessoa perdeu em cada falha (premiado_falhas.acao). */
export const NOME_FALHA_PREMIADO: Record<string, string> = {
  anuncio: "Não recebeu os números do anúncio.",
  vendido: "Não recebeu os números do anúncio vendido.",
  loja: "Não recebeu os números da loja.",
  radar: "Não recebeu os números do pedido no Radar.",
  tirar: "O anúncio saiu do ar, mas os números dele não foram retirados.",
  devolver: "O anúncio voltou ao ar, mas os números dele não voltaram.",
  indicacao: "A indicação não deu os números na hora. Veja se ela está na lista de indicações.",
  telefone: "O WhatsApp confirmado não entrou na conferência de números repetidos.",
};
